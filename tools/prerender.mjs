// Runs after `vite build`. Writes each public page as real HTML, so search
// engines, AI crawlers and link previews can read it without running the app.
//
//   dist/index.html, dist/how-it-works.html, ...   public pages
//   dist/app.html                                  empty shell for app pages
//   dist/404.html                                  same shell, sent with status 404
//   dist/sitemap.xml
//   dist/llms.txt                                  plain-text guide for AI assistants
//
// Usage: npm run build && node tools/prerender.mjs
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'vite';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const ssr = join(root, 'dist-ssr');

const escapeHtml = text => text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// Replace exactly one match, or stop the build: a silent miss would publish
// wrong search tags.
function swap(html, pattern, replacement) {
  if (html.match(new RegExp(pattern, 'g'))?.length !== 1) throw new Error(`prerender: expected one match for ${pattern}`);
  return html.replace(pattern, () => replacement);
}

const TITLE = /<title>[^<]*<\/title>/;
const CANONICAL = /<link rel="canonical"[^>]*>/;
const metaTag = (kind, name) => new RegExp(`<meta ${kind}="${name}"[^>]*>`);
const ROOT = /<div id="root"><\/div>/;

function publicPage(template, { title, description, shareTitle, shareDescription, url, body, jsonLd }) {
  const t = escapeHtml(title);
  const d = escapeHtml(description);
  const st = escapeHtml(shareTitle || title);
  const sd = escapeHtml(shareDescription || description);
  let html = swap(template, TITLE, `<title>${t}</title>`);
  html = swap(html, CANONICAL, `<link rel="canonical" href="${url}" />`);
  html = swap(html, metaTag('name', 'description'), `<meta name="description" content="${d}" />`);
  html = swap(html, metaTag('property', 'og:url'), `<meta property="og:url" content="${url}" />`);
  for (const [kind, prefix] of [['property', 'og'], ['name', 'twitter']]) {
    html = swap(html, metaTag(kind, `${prefix}:title`), `<meta ${kind}="${prefix}:title" content="${st}" />`);
    html = swap(html, metaTag(kind, `${prefix}:description`), `<meta ${kind}="${prefix}:description" content="${sd}" />`);
  }
  if (jsonLd) {
    const json = JSON.stringify(jsonLd).replace(/</g, '\\u003c');
    html = swap(html, /<\/head>/, `<script type="application/ld+json">${json}</script>\n  </head>`);
  }
  return swap(html, ROOT, `<div id="root">${body}</div>`);
}

function appShell(template) {
  let html = swap(template, TITLE, '<title>SLICE</title>');
  html = swap(html, metaTag('name', 'description'), '');
  return swap(html, CANONICAL, '<meta name="robots" content="noindex" />');
}

// Facts for search engines. Keep to what the site itself says.
const structuredData = ({ COMPANY, PRODUCT, SITE_URL, SUPPORT_EMAIL, LANDING_FAQ, PLANS }, description) => ({
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Organization',
      '@id': `${SITE_URL}/#organization`,
      name: PRODUCT,
      legalName: COMPANY,
      url: `${SITE_URL}/`,
      logo: `${SITE_URL}/apple-touch-icon.png`,
      email: SUPPORT_EMAIL
    },
    { '@type': 'WebSite', '@id': `${SITE_URL}/#website`, name: PRODUCT, url: `${SITE_URL}/`, publisher: { '@id': `${SITE_URL}/#organization` } },
    {
      '@type': 'SoftwareApplication',
      name: PRODUCT,
      description,
      url: `${SITE_URL}/`,
      applicationCategory: 'DesignApplication',
      operatingSystem: 'Web browser',
      featureList: [
        'Cuts an email design into sections with a model trained on email layouts',
        'Creates Klaviyo drag-and-drop templates',
        'Splits product rows into columns',
        'Writes alt text for each slice',
        'Sends slices to Braze and Mailchimp image libraries',
        'ZIP export for any email platform'
      ],
      // Same prices as the homepage and the Plan page.
      offers: PLANS.map(plan => ({
        '@type': 'Offer', name: plan.name, price: String(plan.price), priceCurrency: 'USD',
        description: `${plan.emails.toLocaleString('en-US')} emails a month`
      })),
      publisher: { '@id': `${SITE_URL}/#organization` }
    },
    {
      '@type': 'FAQPage',
      '@id': `${SITE_URL}/#faq`,
      mainEntity: LANDING_FAQ.map(item => ({
        '@type': 'Question',
        name: item.q,
        acceptedAnswer: { '@type': 'Answer', text: item.a }
      }))
    }
  ]
});

async function main() {
  await build({
    root,
    logLevel: 'warn',
    build: { ssr: 'src/entry-server.jsx', outDir: ssr, emptyOutDir: true, copyPublicDir: false }
  });
  const app = await import(pathToFileURL(join(ssr, 'entry-server.js')));
  const template = await readFile(join(dist, 'index.html'), 'utf8');

  const shell = appShell(template);
  await writeFile(join(dist, 'app.html'), shell);
  await writeFile(join(dist, '404.html'), shell);

  for (const [path, page] of Object.entries(app.PUBLIC_PAGES)) {
    const body = app.render(path);
    if (!body.includes('<h1')) throw new Error(`prerender: ${path} has no heading`);
    const html = publicPage(template, {
      ...page,
      url: app.canonicalUrl(path),
      body,
      jsonLd: path === '/' ? structuredData(app, page.description) : null
    });
    const file = path === '/' ? 'index.html' : `${path.slice(1)}.html`;
    await mkdir(dirname(join(dist, file)), { recursive: true }); // nested pages, e.g. /guides/klaviyo
    await writeFile(join(dist, file), html);
    console.log(`prerendered ${path} -> dist/${file}`);
  }

  const today = new Date().toISOString().slice(0, 10);
  const urls = Object.entries(app.PUBLIC_PAGES)
    .filter(([, page]) => page.sitemap)
    .map(([path]) => `  <url><loc>${app.canonicalUrl(path)}</loc><lastmod>${today}</lastmod></url>`)
    .join('\n');
  await writeFile(
    join(dist, 'sitemap.xml'),
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`
  );
  // A plain-text guide for AI assistants (llmstxt.org), built from the same
  // facts as the pages so it can't drift from them.
  await writeFile(join(dist, 'llms.txt'), app.llmsTxt(app));
  console.log('wrote dist/llms.txt');
  await rm(ssr, { recursive: true, force: true });
}

// Exit explicitly: the Supabase client keeps a timer running.
main().then(() => process.exit(0), error => {
  console.error(error);
  process.exit(1);
});
