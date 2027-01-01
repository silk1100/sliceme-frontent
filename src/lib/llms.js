// llms.txt (llmstxt.org): a plain-text guide to SLICE for AI assistants and
// the tools that feed them. Built at deploy time by tools/prerender.mjs from
// the same facts the pages use (plans, FAQ, page list), so it stays true.
// Only say what the public site says; nothing unreleased.

const money = n => (n === 0 ? '$0' : `$${n} a month`);

export function llmsTxt({ PRODUCT, COMPANY, SITE_URL, SUPPORT_EMAIL, PUBLIC_PAGES, PLANS, LANDING_FAQ }) {
  const pages = Object.entries(PUBLIC_PAGES)
    .filter(([, page]) => page.sitemap)
    .map(([path, page]) => `- [${page.title.replace(/ \| SLICE$/, '')}](${SITE_URL}${path === '/' ? '/' : path}): ${page.description}`);
  const legal = Object.entries(PUBLIC_PAGES)
    .filter(([, page]) => !page.sitemap)
    .map(([path, page]) => `- [${page.title.replace(/ \| SLICE$/, '')}](${SITE_URL}${path}): ${page.description}`);
  const plans = PLANS.map(plan => `- ${plan.name}: ${money(plan.price)}, ${plan.emails.toLocaleString('en-US')} emails a month. ${plan.note}.`);

  return `# ${PRODUCT}

> ${PRODUCT} (${SITE_URL}) turns an email design into ready-to-send image slices. Upload a PNG or JPG of the whole email; a model trained on email layouts finds each section, cuts it, splits product rows into columns and labels each slice (hero, body, call to action, product, logo, footer). ${PRODUCT} then builds a drag-and-drop template in Klaviyo, adds the slices to a Braze or Mailchimp image library, or gives you a ZIP for any other email platform.

## What it does

- Cuts an email design into slices in the gaps between sections. Paragraphs stay in one piece, product rows become columns, grids keep the same columns on every row, and a logo bar on top of the hero gets its own slice.
- Lets you check and adjust every cut in a browser editor before anything is sent: move cuts, split rows into up to 4 columns, change a slice's type, leave slices out.
- Klaviyo: creates a new drag-and-drop template with one image block per slice, no padding, and side-by-side slices as Klaviyo columns. It can use a brand's own header and footer (a base template), writes alt text for each slice, and can add a default link.
- Braze and Mailchimp: adds the slices, in order, to the brand's media library (Braze) or File Manager (Mailchimp). Connected with an API key.
- Any other platform (Attentive, Iterable, Customer.io and others): download the slices as one ZIP, with a file listing each slice's position.
- Picks JPG for photos and PNG for flat artwork, per slice, to keep files small.
- Works from any exported image, whatever made it (Figma, Photoshop, Canva).
- Teams: a workspace shares its projects and brands, and everyone in it can send. Unlimited brands and teammates on every plan.

## Pricing

Priced by emails, not seats. Each design uploaded counts as one email; editing cuts, downloading and sending again cost nothing extra. Yearly billing gives two months free.

${plans.join('\n')}
- Enterprise: more emails, or a model trained on your own designs. Contact ${SUPPORT_EMAIL}.

## Questions

${LANDING_FAQ.map(item => `### ${item.q}\n\n${item.a}`).join('\n\n')}

## Pages

${pages.join('\n')}

## Optional

${legal.join('\n')}

## Contact

${COMPANY}. Support: ${SUPPORT_EMAIL}. Sign up free at ${SITE_URL}/register.
`;
}
