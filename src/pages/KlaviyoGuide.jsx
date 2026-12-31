// Klaviyo user guide (/guides/klaviyo): the "User guide" article on SLICE's
// Klaviyo app listing. Public and prerendered. Describe only what works today.

import { Link } from 'react-router-dom';
import SiteFooter from '../components/SiteFooter';
import { PRODUCT, SUPPORT_EMAIL, supportMailto } from '../lib/site';
import './Legal.css';

const Mail = () => <a href={supportMailto('Klaviyo integration')}>{SUPPORT_EMAIL}</a>;

const SECTIONS = [
  ['What you need', <>
    <ul>
      <li>A SLICE account. The Free plan works; <Link to="/register">create one here</Link>.</li>
      <li>A Klaviyo account you can sign in to. To connect it, you must be the owner or an admin of your SLICE workspace.</li>
      <li>A finished email design exported as a PNG or JPG, ideally at 2x (1200px wide for a 600px email).</li>
    </ul>
  </>],
  ['1. Connect Klaviyo', <>
    <p>In SLICE, open <strong>Brands</strong> in the sidebar and click <strong>Connect Klaviyo</strong>. (Installing SLICE from Klaviyo’s app listing brings you to the same step.) Sign in to Klaviyo, choose the account to connect and click <strong>Allow</strong>. You’re brought back to Brands with the account listed as a brand.</p>
    <p>Each Klaviyo account is one brand. Agencies can connect as many brands as they manage, and everyone in the SLICE workspace can send to them.</p>
  </>],
  ['2. Choose a base template (optional)', <>
    <p>On Brands, click <strong>Choose base template</strong> and pick one of the brand’s drag-and-drop templates that has its header and footer. Every send then starts from it.</p>
    <ul>
      <li>To choose exactly where the slices go, add a text block that says only <strong>SLICE</strong> to the base template.</li>
      <li>Without that block, the slices replace whatever sits between the template’s universal header and footer sections.</li>
      <li>Without a base template, the new template contains only the slices.</li>
    </ul>
  </>],
  ['3. Upload and review your design', <>
    <p>Upload the design on <strong>Projects</strong>. SLICE’s model finds the hero, copy, buttons, logo and product grids, and proposes slices in a few seconds. In the editor you can move cuts, split a row into columns, untick slices you don’t want, and pick PNG, JPG or Auto (the best format per slice) under <strong>Advanced</strong>.</p>
  </>],
  ['4. Send to Klaviyo', <>
    <p>Click <strong>Send to email platform</strong>, choose the brand and click <strong>Create template</strong>. SLICE uploads the slices to the brand’s Klaviyo image library and creates a new drag-and-drop template named after your design:</p>
    <ul>
      <li>One Image block per slice, with no gaps, so it looks like your design.</li>
      <li>Side-by-side slices become columns that stay side by side on mobile.</li>
      <li>Every image gets short alt text taken from its words, like “Shop Sale”.</li>
    </ul>
    <p>Click <strong>Open template in Klaviyo</strong> to edit it and add links. If you manage several Klaviyo accounts, switch to the brand’s account in Klaviyo first.</p>
  </>],
  ['What SLICE can access', <>
    <p>SLICE asks Klaviyo for permission to read your account name and templates and to create templates and images. It never reads profiles, lists or campaign data. Connection tokens are stored encrypted. See the <Link to="/privacy">Privacy Policy</Link>.</p>
  </>],
  ['Disconnect', <>
    <p>On Brands, click <strong>Disconnect</strong> next to the brand. SLICE’s access is revoked in Klaviyo straight away; templates you already sent stay in Klaviyo. You can also remove SLICE from Klaviyo’s integrations page.</p>
  </>],
  ['Troubleshooting', <>
    <ul>
      <li><strong>“Reconnect this brand”</strong>: Klaviyo ended the connection. Click Reconnect on Brands.</li>
      <li><strong>Header and footer arrive as regular blocks</strong>: Klaviyo doesn’t let apps reuse universal sections in a new template, so they’re copied as regular blocks that look the same.</li>
      <li><strong>A slice is over 5 MB</strong>: Klaviyo’s image limit. Choose JPG or Auto under Advanced.</li>
      <li><strong>The template won’t open</strong>: you’re signed in to a different Klaviyo account. Switch accounts in Klaviyo and open it from your templates.</li>
    </ul>
    <p>Anything else: email <Mail />.</p>
  </>]
];

export default function KlaviyoGuide() {
  return (
    <div className="legal-page brand-page">
      <header className="legal-header brand-container">
        <Link to="/" className="wordmark" aria-label={`${PRODUCT} home`}>{PRODUCT}</Link>
      </header>
      <main className="legal-main">
        <h1 className="display display--h1">Get started with SLICE for Klaviyo</h1>
        <p className="legal-updated">Turn a finished email design into a Klaviyo drag-and-drop template in four steps.</p>
        {SECTIONS.map(([heading, body]) => (
          <section key={heading}>
            <h2 className="display display--h3">{heading}</h2>
            {body}
          </section>
        ))}
      </main>
      <SiteFooter />
    </div>
  );
}
