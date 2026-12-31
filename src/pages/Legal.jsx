// Terms of Service (/terms) and Privacy Policy (/privacy).
//
// DRAFT wording written from how the app works (Supabase accounts, Stripe
// billing, designs processed by the SLICE API, images cached in the browser).
// Have it reviewed before relying on it. Names and contacts live in lib/site.js.

import { Link } from 'react-router-dom';
import SiteFooter from '../components/SiteFooter';
import { COMPANY, COPYRIGHT_AGENT, LEGAL_UPDATED, PRODUCT, SITE_URL, SUPPORT_EMAIL, supportMailto } from '../lib/site';
import './Legal.css';

const Mail = () => <a href={supportMailto()}>{SUPPORT_EMAIL}</a>;

const TERMS = [
  ['Agreement', <>
    <p>These Terms govern your use of {PRODUCT} at {SITE_URL} (the “Service”), run by {COMPANY} (“we”, “us”). By creating an account or using the Service you agree to them. If you use the Service for a company, you agree on its behalf.</p>
  </>],
  ['Business use', <>
    <p>{PRODUCT} is a professional tool for businesses and is sold for business use only, not for personal, family or household use. By buying a paid plan you confirm that you are buying it for a business, such as your company, your agency or your work as a freelancer, and that you have the authority to do so.</p>
  </>],
  ['Your account', <>
    <p>You need an account to use the Service. Keep your login details private and tell us at <Mail /> if you think someone else has used your account. You are responsible for what happens under your account.</p>
  </>],
  ['Your designs', <>
    <p>You keep all rights to the designs you upload and the slices you create. You give us permission to store and process them only to run the Service for you (for example, to detect sections, save your slices and let you reopen projects on any device). Projects belong to your workspace: everyone in it can see and open them. Only upload designs you have the right to use.</p>
  </>],
  ['Acceptable use', <>
    <p>Don’t use the Service to break the law, infringe anyone’s rights, upload malware, overload or probe our systems, get around usage limits, or resell the Service without our written permission.</p>
    <p>Also don’t, without our written permission:</p>
    <ul>
      <li>copy, scrape or harvest the Service, its website or its content with bots, crawlers or other automated tools, except search engines indexing our public pages;</li>
      <li>access the Service through anything other than the website and features we provide, or use it automatically at a scale beyond normal use;</li>
      <li>reverse engineer, decompile or try to extract the source code, models, training data or slicing methods behind the Service, except where the law expressly allows it;</li>
      <li>use the Service, its outputs or its content to build, train or improve a competing product or machine-learning model;</li>
      <li>copy or imitate the website’s design, text or branding in a way that could confuse people about who runs it.</li>
    </ul>
  </>],
  ['Copyright complaints', <>
    <p>We respect copyright and respond to notices that meet the Digital Millennium Copyright Act (17 U.S.C. § 512). If you believe something stored on the Service infringes your copyright, send a written notice to our designated agent with:</p>
    <ul>
      <li>your physical or electronic signature;</li>
      <li>the copyrighted work you say is infringed;</li>
      <li>the material you say infringes it, with enough detail for us to find it (for example, the workspace or project and the image);</li>
      <li>your name, address, telephone number and email address;</li>
      <li>a statement that you believe in good faith the use isn’t authorised by the copyright owner, its agent or the law;</li>
      <li>a statement, under penalty of perjury, that the information is accurate and that you are the owner or authorised to act for the owner.</li>
    </ul>
    <p>
      Designated agent: {COPYRIGHT_AGENT.name}, {COPYRIGHT_AGENT.organization}, {COPYRIGHT_AGENT.address.join(', ')}.
      Phone {COPYRIGHT_AGENT.phone}. Email <a href={`mailto:${COPYRIGHT_AGENT.email}?subject=${encodeURIComponent('Copyright notice')}`}>{COPYRIGHT_AGENT.email}</a>.
    </p>
    <p>When we receive a valid notice we remove or disable the material and tell the person who uploaded it. If you believe material was removed by mistake, you can send us a counter-notice as the law describes, and we may restore it unless the complainant tells us they have started a court case. We close the accounts of people who repeatedly infringe copyright. Knowingly false notices or counter-notices can make the sender liable for damages.</p>
  </>],
  ['Our software and content', <>
    <p>{PRODUCT}, including its website, design, text, software, models and slicing methods, belongs to {COMPANY} and is protected by copyright and other laws. These Terms give you a personal right to use the Service as offered; they don’t transfer any ownership or grant any other rights. Your designs and slices stay yours, as set out under “Your designs”.</p>
  </>],
  ['Plans, billing and cancellation', <>
    <p>Free and paid plans include a monthly number of emails (one uploaded design counts as one email), and paid plans differ only in how many: the current plans, prices and limits are shown on the Plan page. You can move to a bigger or smaller plan from the Plan page; a change between paid plans takes effect right away, with a credit or charge for the rest of the current period. Clicking a plan’s purchase button means you agree to the renewal terms shown on the Plan page. A plan belongs to a workspace: its owner buys, changes and cancels it, and everyone in the workspace shares its emails. Paid plans are sold through Link, the checkout run by our payment provider Stripe, which acts as the merchant of record: your receipts and invoices come from Link, and your card statement shows LINK.COM followed by SLICE. Plans are billed in advance, each month or each year depending on what you choose, and renew automatically until you cancel. On yearly plans the allowance still resets every month, and unused emails don’t carry over. Switching from monthly to yearly takes effect right away: you pay for the year, less a credit for the unused part of your current month. Switching from yearly to monthly takes effect at the end of the year you paid for. You can cancel any time with the Cancel plan button on the Plan page; your plan stays active until the end of the period you paid for. Refunds are covered by our <Link to="/refunds">Refund Policy</Link>. If the price of your plan changes, we will email you between 7 and 30 days before the change takes effect and tell you how to cancel.</p>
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
    <p>We collect what we need to run {PRODUCT}: your account email, the designs you upload and the slices you make, your plan and usage, payment status from Stripe, cookie-free visitor statistics and, only if you accept, recordings of visits to our public pages. We don’t sell your data or use it for advertising.</p>
  </>],
  ['What we collect', <>
    <ul>
      <li><strong>Account:</strong> your email address and sign-in details, handled by our authentication provider (Supabase). Passwords are never visible to us.</li>
      <li><strong>Designs and results:</strong> the images you upload are sent to our servers to detect sections and are stored, with the detection results, file names, image sizes, the slices you save and a small preview image of the top of each design, in your workspace.</li>
      <li><strong>Billing:</strong> your plan, subscription status, usage counts, and a record of the renewal terms you agreed to and when. Payments are processed by Stripe; we don’t receive or store your full card number.</li>
      <li><strong>Settings:</strong> small preferences saved to your account, such as projects you removed from your history.</li>
      <li><strong>Visitor statistics:</strong> pages viewed, the site or campaign link that brought you here, approximate location, browser and device type, and key steps such as signing up, uploading or exporting. We don’t include your email address, designs, file names or account ID.</li>
      <li><strong>Visit recordings, only if you accept:</strong> clicks, scrolling, mouse movement and what the page showed, on our home page and editor demo, recorded with Microsoft Clarity. Recording stops before a design of your own opens, and never runs on sign-in, project, editor or billing pages.</li>
      <li><strong>Support:</strong> anything you send us at <Mail />.</li>
    </ul>
  </>],
  ['Stored in your browser', <>
    <p>Designs you upload are stored on our servers (Cloudflare R2), so you and your teammates can reopen projects on any device. To open your designs quickly, the app also keeps copies of the images you uploaded and your sign-in session in your browser’s storage on that device. Signing out removes the design images from that browser. We don’t use advertising cookies. Our visitor statistics don’t store anything in your browser; visit recordings use cookies, only if you accept them. See the <Link to="/cookies">Cookie Policy</Link>.</p>
  </>],
  ['How we use it', <>
    <p>To provide and improve the Service, process payments, enforce plan limits, keep the Service secure, and contact you about your account or important changes.</p>
  </>],
  ['Who we share it with', <>
    <p>Only with providers that run parts of the Service for us: Supabase (accounts and data), Stripe (payments), Netlify (website hosting), Render (API hosting), RunPod (section detection), Cloudflare (design and preview image storage), Anthropic (alt text for slices you send to an email platform) and Umami (visitor statistics). When you send slices to a connected email platform such as Klaviyo, we upload them to your account there. They may only use your data to provide their services to us. If you accept visit recordings, Microsoft (Clarity) receives them and handles them under the <a href="https://privacy.microsoft.com/privacystatement" rel="noreferrer">Microsoft Privacy Statement</a>; we tell Clarity not to use them for advertising. We may also share data if the law requires it.</p>
  </>],
  ['How long we keep it', <>
    <p>We keep a workspace’s most recent projects, as many as its plan has emails a month (10 on Free, 100 on Pro, 400 on Growth, 1,500 on Agency); older projects are deleted automatically, with their stored designs and preview images. Other data is kept while your account is open. When you ask us to close your account, we delete your designs, preview images, results and account data within 30 days, except records we must keep by law (such as billing records and your agreement to renewal terms, which we keep for at least three years).</p>
  </>],
  ['Your choices and rights', <>
    <p>You can see and change your account details on the Account page, and ask us at <Mail /> for a copy of your data, to correct it, or to delete your account. Depending on where you live (for example California or the EU), you may have further rights; we will honour them.</p>
  </>],
  ['California residents', <>
    <p>We don’t sell or share your personal information for cross-context behavioural advertising, and we don’t use it to make decisions that have legal or similarly significant effects on you. You can ask to know, correct or delete the personal information we hold about you at <Mail />, and we won’t treat you differently for asking. We verify requests by replying to your account’s email address.</p>
  </>],
  ['Do Not Track', <>
    <p>We don’t track you across other websites, so there is no cross-site tracking for “Do Not Track” to turn off. If your browser sends a Global Privacy Control signal, we treat it as declining visit recordings.</p>
  </>],
  ['Security', <>
    <p>Data is sent over encrypted connections (HTTPS) and stored with our providers, who protect it with industry-standard safeguards. No system is perfectly secure; if a breach affects your personal information, we will notify you as the law requires.</p>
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

const COOKIES = [
  ['Summary', <>
    <p>{PRODUCT} stores what it needs to work in your browser. We count visits with Umami, which works without cookies. The only optional cookies are for visit recordings, and they are set only if you accept. We don’t use advertising cookies.</p>
  </>],
  ['What we store and why', <>
    <ul>
      <li><strong>Sign-in session</strong> (browser local storage, set by our authentication provider Supabase): keeps you signed in. Strictly necessary. Removed when you sign out.</li>
      <li><strong>Design images and uploads in progress</strong> (browser IndexedDB): lets you reopen your designs without uploading them again. Part of the service you asked for. Removed when you sign out.</li>
      <li><strong>Your cookie choice</strong> (browser local storage): remembers whether you accepted visit recordings. Strictly necessary.</li>
    </ul>
    <p>None of these are shared with advertisers or used to follow you across other sites.</p>
  </>],
  ['Optional: visit recordings', <>
    <p>If you accept, Microsoft Clarity records clicks, scrolling and mouse movement on our home page and editor demo, so we can see what is confusing. It sets two cookies on our site: <strong>_clck</strong> (recognises your browser, up to one year) and <strong>_clsk</strong> (joins the pages of one visit, one day). Microsoft may also set cookies on its own domains; see the <a href="https://privacy.microsoft.com/privacystatement" rel="noreferrer">Microsoft Privacy Statement</a>. Designs you open are not recorded.</p>
  </>],
  ['Payment pages', <>
    <p>When you upgrade, you pay on Stripe’s checkout page. Stripe sets its own cookies there to process the payment and prevent fraud; see <a href="https://stripe.com/legal/cookies-policy" rel="noreferrer">Stripe’s cookie policy</a>.</p>
  </>],
  ['Consent', <>
    <p>We ask before any optional cookies are set, and SLICE works the same if you decline. Change your mind at any time with “Cookie settings” at the bottom of this page; declining also deletes the two Clarity cookies from our site. Our visitor statistics (Umami) don’t set cookies or store anything in your browser; the <Link to="/privacy">Privacy Policy</Link> lists what they include.</p>
  </>],
  ['Your control', <>
    <p>You can clear this storage at any time by signing out or clearing your browser’s site data; you’ll need to sign in again and re-open designs with their original files.</p>
  </>],
  ['Contact', <>
    <p>{COMPANY} · <Mail /></p>
  </>]
];

const REFUNDS = [
  ['Summary', <>
    <p>You can cancel a paid plan at any time. Cancelling stops future charges; your plan stays active until the end of the period you already paid for. Payments for a period that has started are generally not refunded, except as described below or where the law requires.</p>
  </>],
  ['How to cancel', <>
    <p>Go to Plan in the app, choose Cancel plan and confirm in Stripe’s billing portal. You can also email <Mail /> from your account’s email address and we will cancel for you.</p>
  </>],
  ['When we refund', <>
    <ul>
      <li>Yearly plans: full refund if you ask within 14 days of the purchase or a yearly renewal. This also covers switching from monthly to yearly: we refund the yearly charge and move you back to monthly. After 14 days, cancelling stops the next renewal and your plan stays active until the end of the year you paid for.</li>
      <li>You were charged by mistake or more than once: we refund the incorrect charge in full.</li>
      <li>The Service was unavailable or not working for a significant part of your billing period because of a problem on our side: email us within 30 days of the charge and we will refund or credit that period.</li>
      <li>Where the law where you live gives you a right to a refund.</li>
    </ul>
  </>],
  ['How refunds are paid', <>
    <p>Payments are sold through Link, Stripe’s checkout, which is the merchant of record and sends your receipts. Approved refunds go back to the original payment method through Link. Your bank may take 5–10 business days to show it. To ask for a refund, email <Mail /> or contact Link using the link in your receipt.</p>
  </>],
  ['Contact', <>
    <p>Billing questions: <Mail /></p>
  </>]
];

function LegalPage({ title, sections }) {
  return (
    <div className="legal-page brand-page">
      <header className="legal-header brand-container">
        <Link to="/" className="wordmark" aria-label={`${PRODUCT} home`}>{PRODUCT}</Link>
      </header>
      <main className="legal-main">
        <h1 className="display display--h1">{title}</h1>
        <p className="legal-updated">Last updated {LEGAL_UPDATED}</p>
        {sections.map(([heading, body]) => (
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

export function Terms() {
  return <LegalPage title="Terms of Service" sections={TERMS} />;
}

export function Privacy() {
  return <LegalPage title="Privacy Policy" sections={PRIVACY} />;
}

export function Cookies() {
  return <LegalPage title="Cookie Policy" sections={COOKIES} />;
}

export function Refunds() {
  return <LegalPage title="Refund Policy" sections={REFUNDS} />;
}
