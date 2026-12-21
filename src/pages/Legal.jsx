// Terms of Service (/terms) and Privacy Policy (/privacy).
//
// DRAFT wording written from how the app works (Supabase accounts, Stripe
// billing, designs processed by the SLICE API, images cached in the browser).
// Have it reviewed before relying on it. Names and contacts live in lib/site.js.

import { Link } from 'react-router-dom';
import SiteFooter from '../components/SiteFooter';
import { COMPANY, LEGAL_UPDATED, PRODUCT, SITE_URL, SUPPORT_EMAIL, supportMailto } from '../lib/site';
import './Legal.css';

const Mail = () => <a href={supportMailto()}>{SUPPORT_EMAIL}</a>;

const TERMS = [
  ['Agreement', <>
    <p>These Terms govern your use of {PRODUCT} at {SITE_URL} (the “Service”), run by {COMPANY} (“we”, “us”). By creating an account or using the Service you agree to them. If you use the Service for a company, you agree on its behalf.</p>
  </>],
  ['Your account', <>
    <p>You need an account to use the Service. Keep your login details private and tell us at <Mail /> if you think someone else has used your account. You are responsible for what happens under your account.</p>
  </>],
  ['Your designs', <>
    <p>You keep all rights to the designs you upload and the slices you create. You give us permission to store and process them only to run the Service for you (for example, to detect sections and save your slices). Only upload designs you have the right to use.</p>
  </>],
  ['Acceptable use', <>
    <p>Don’t use the Service to break the law, infringe anyone’s rights, upload malware, overload or probe our systems, get around usage limits, or resell the Service without our written permission.</p>
  </>],
  ['Plans, billing and cancellation', <>
    <p>Free and paid plans include a monthly number of images; the current limits are shown on the Plan page. Paid plans are billed in advance each month through Stripe and renew automatically until you cancel. You can cancel any time from the Plan page; your plan stays active until the end of the period you paid for. Except where the law requires otherwise, payments are non-refundable. We will tell you in advance before changing prices for your plan.</p>
  </>],
  ['Availability and changes', <>
    <p>We work to keep the Service running and accurate, but it is provided “as is”: section detection is automatic and can be wrong, so check your slices before you use them. We may change or discontinue features, and will give notice of changes that significantly affect paid plans.</p>
  </>],
  ['Ending your account', <>
    <p>You can stop using the Service at any time and ask us to close your account at <Mail />. We may suspend or close accounts that break these Terms. Sections that by their nature should continue (such as liability limits) survive closure.</p>
  </>],
  ['Liability', <>
    <p>To the extent the law allows, {COMPANY} is not liable for indirect or consequential losses, lost profits or lost data, and our total liability for any claim is limited to the amount you paid us in the 12 months before it.</p>
  </>],
  ['Governing law', <>
    <p>These Terms are governed by the laws of the State of California, without regard to its conflict-of-law rules. Disputes will be handled in the state or federal courts located in California, unless the law where you live requires otherwise.</p>
  </>],
  ['Changes to these Terms', <>
    <p>We may update these Terms. We will post the new version here with a new date, and tell you by email or in the app before significant changes take effect. Continuing to use the Service after that means you accept them.</p>
  </>],
  ['Contact', <>
    <p>Questions about these Terms: <Mail />.</p>
  </>]
];

const PRIVACY = [
  ['Summary', <>
    <p>We collect what we need to run {PRODUCT}: your account email, the designs you upload and the slices you make, your plan and usage, and payment status from Stripe. We don’t sell your data or use it for advertising.</p>
  </>],
  ['What we collect', <>
    <ul>
      <li><strong>Account:</strong> your email address and sign-in details, handled by our authentication provider (Supabase). Passwords are never visible to us.</li>
      <li><strong>Designs and results:</strong> the images you upload are sent to our servers to detect sections; the detection results, file names, image sizes and the slices you save are stored with your account.</li>
      <li><strong>Billing:</strong> your plan, subscription status and usage counts. Payments are processed by Stripe; we don’t receive or store your full card number.</li>
      <li><strong>Settings:</strong> small preferences saved to your account, such as projects you removed from your history.</li>
      <li><strong>Support:</strong> anything you send us at <Mail />.</li>
    </ul>
  </>],
  ['Stored in your browser', <>
    <p>To open your designs quickly, the app keeps copies of the images you uploaded and your sign-in session in your browser’s storage on that device. Signing out removes the design images from that browser. We don’t use advertising or tracking cookies.</p>
  </>],
  ['How we use it', <>
    <p>To provide and improve the Service, process payments, enforce plan limits, keep the Service secure, and contact you about your account or important changes.</p>
  </>],
  ['Who we share it with', <>
    <p>Only with providers that run parts of the Service for us: Supabase (accounts and data), Stripe (payments), Netlify (website hosting) and Render (API hosting). They may only use your data to provide their services to us. We may also share data if the law requires it.</p>
  </>],
  ['How long we keep it', <>
    <p>While your account is open. When you ask us to close your account, we delete your designs, results and account data within 30 days, except records we must keep by law (such as billing records).</p>
  </>],
  ['Your choices and rights', <>
    <p>You can see and change your account details on the Account page, and ask us at <Mail /> for a copy of your data, to correct it, or to delete your account. Depending on where you live (for example California or the EU), you may have further rights; we will honour them.</p>
  </>],
  ['Children', <>
    <p>The Service is for business use and isn’t meant for anyone under 16.</p>
  </>],
  ['Changes', <>
    <p>We will post any update here with a new date and tell you about significant changes.</p>
  </>],
  ['Contact', <>
    <p>{COMPANY} · <Mail /></p>
  </>]
];

function LegalPage({ title, sections }) {
  return (
    <div className="legal-page">
      <header className="legal-header">
        <Link to="/" className="legal-logo" aria-label={`${PRODUCT} home`}>{PRODUCT}</Link>
      </header>
      <main className="legal-main">
        <h1>{title}</h1>
        <p className="legal-updated">Last updated {LEGAL_UPDATED}</p>
        {sections.map(([heading, body]) => (
          <section key={heading}>
            <h2>{heading}</h2>
            {body}
          </section>
        ))}
      </main>
      <SiteFooter tone="light" />
    </div>
  );
}

export function Terms() {
  return <LegalPage title="Terms of Service" sections={TERMS} />;
}

export function Privacy() {
  return <LegalPage title="Privacy Policy" sections={PRIVACY} />;
}
