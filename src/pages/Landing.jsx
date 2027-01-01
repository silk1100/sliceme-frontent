import { Link } from 'react-router-dom';
import MarketingHeader from '../components/MarketingHeader';
import SiteFooter from '../components/SiteFooter';
import SliceReel from '../components/SliceReel';
import './Landing.css';

const STEPS = [
  { title: 'Upload', text: 'Drag in a PNG or JPG of the email, or several at once' },
  { title: 'Review', text: 'Check the cuts SLICE placed and move any of them' },
  { title: 'Send', text: 'Create a drag-and-drop template in Klaviyo, or download every slice in one ZIP' },
];

const FEATURES = [
  { title: 'Alt text written for you', text: 'Each slice gets the words printed on it, like “Shop the sale”. Photos without words get the email’s name.' },
  { title: 'Smaller files', text: 'Auto format picks JPG for photos and PNG for flat artwork, and shows how much it saved.' },
  { title: 'One link per brand', text: 'Set a brand’s default link once. Every slice without its own link goes there.' },
  { title: 'Kind to Klaviyo’s limits', text: 'Slices already in a brand’s Klaviyo library are reused, not uploaded again.' },
  { title: 'Built for teams', text: 'One workspace for everyone. Projects and brands are shared; owners and admins manage the rest.' },
  { title: 'Safe client connections', text: 'Brands connect through Klaviyo’s own sign-in. No API keys to pass around, and Disconnect ends access.' },
];

const PLANS = [
  { name: 'Free', price: '$0', emails: '10 emails a month', note: 'No card needed' },
  { name: 'Pro', price: '$39', emails: '100 emails a month', note: 'For a brand sending a few campaigns a week' },
  { name: 'Growth', price: '$99', emails: '400 emails a month', note: 'For busy brands and small agencies' },
  { name: 'Agency', price: '$249', emails: '1,500 emails a month', note: 'For agencies running many brands' },
];

const FAQ = [
  {
    q: 'What do I get in Klaviyo?',
    a: 'A new drag-and-drop template with one image block per slice, no padding, and side-by-side slices in Klaviyo columns. You can edit it in Klaviyo like any other template.',
  },
  {
    q: 'Can it use our header and footer?',
    a: 'Yes. Choose a base template for each brand. SLICE puts the slices between its header and footer, or wherever you place a text block that says SLICE.',
  },
  {
    q: 'Is connecting a client’s Klaviyo account safe?',
    a: 'You sign in through Klaviyo and approve access there. SLICE can read the account name and templates, and create templates and images. Tokens are stored encrypted, and Disconnect revokes access.',
  },
  {
    q: 'We design in Canva or Photoshop. Does that work?',
    a: 'Yes. Export the email as one PNG or JPG and upload it. SLICE works from the image, whatever made it.',
  },
  {
    q: 'We don’t use Klaviyo.',
    a: 'Download the slices as one ZIP, with a file that lists each slice’s position, and upload them to any email platform. More platforms are coming.',
  },
  {
    q: 'How are emails counted?',
    a: 'Each design you upload is one email. Editing the cuts, downloading and sending to Klaviyo again cost nothing extra. Every plan includes unlimited brands and teammates.',
  },
];

// Small pictures of the product, drawn in CSS so they follow the brand tokens.
function BaseTemplatePicture() {
  return (
    <div className="landing-pic landing-pic--base" aria-hidden="true">
      <div className="pic-band">Your header</div>
      <div className="pic-slice" />
      <div className="pic-row"><div className="pic-slice" /><div className="pic-slice" /></div>
      <div className="pic-slice pic-slice--short" />
      <div className="pic-band">Your footer</div>
    </div>
  );
}

function PhonePicture() {
  return (
    <div className="landing-pic landing-pic--phone" aria-hidden="true">
      <div className="pic-phone">
        <div className="pic-slice" />
        <div className="pic-row pic-row--cut"><div className="pic-slice" /><div className="pic-slice" /></div>
        <div className="pic-row pic-row--cut"><div className="pic-slice" /><div className="pic-slice" /></div>
        <div className="pic-slice pic-slice--short" />
      </div>
    </div>
  );
}

function ModelPicture() {
  return (
    <div className="landing-pic landing-pic--model" aria-hidden="true">
      {['Hero', 'Body', 'CTA', 'Product grid', 'Footer'].map(name => (
        <div key={name} className="pic-labelled">
          <span className="pic-chip">{name}</span>
        </div>
      ))}
    </div>
  );
}

export default function Landing() {
  return (
    <div className="landing brand-page">
      <MarketingHeader />

      <main>
        <div className="landing-main brand-container">
          <section className="landing-hero">
            <h1 className="display display--h1">Email designs, cut clean</h1>
            <p className="lede">
              Upload a design. SLICE finds every section, you check the cuts, and it lands in Klaviyo as a drag-and-drop template.
            </p>
            <div className="landing-actions">
              <Link to="/register" className="btn btn--primary btn--lg">Slice your first design</Link>
              <Link to="/how-it-works" className="text-link">Try the editor</Link>
            </div>
            <p className="landing-platforms">Sends to Klaviyo · ZIP for any other email platform · Free for 10 emails a month, no card</p>
          </section>

          <div className="landing-demo"><SliceReel /></div>

          <section className="landing-steps" id="how" aria-label="How it works">
            <ol>
              {STEPS.map((step, i) => (
                <li key={step.title}>
                  <span className="landing-step-n" aria-hidden="true">0{i + 1}</span>
                  <h2 className="display display--h3">{step.title}</h2>
                  <p>{step.text}</p>
                </li>
              ))}
            </ol>
          </section>
        </div>

        <section className="landing-section brand-container" aria-labelledby="only-slice">
          <h2 id="only-slice" className="display display--h2">The email you designed, not a rough copy</h2>
          <div className="landing-cards">
            <article className="panel landing-card">
              <BaseTemplatePicture />
              <h3 className="display display--h3">Your header and footer, every time</h3>
              <p>Pick a base template for each brand. Slices go between its header and footer, so every send starts on brand.</p>
            </article>
            <article className="panel landing-card">
              <PhonePicture />
              <h3 className="display display--h3">Columns that hold on phones</h3>
              <p>Side-by-side slices stay side by side on mobile, the way the design shows them, instead of stacking.</p>
            </article>
            <article className="panel landing-card">
              <ModelPicture />
              <h3 className="display display--h3">A model that reads email layouts</h3>
              <p>Trained on email designs, SLICE tells heroes, body copy, buttons, product grids and footers apart, and splits product rows into columns.</p>
            </article>
          </div>
        </section>

        <section className="landing-section brand-container" aria-labelledby="in-every-send">
          <h2 id="in-every-send" className="display display--h2">Handled in every send</h2>
          <ul className="landing-features">
            {FEATURES.map(item => (
              <li key={item.title}>
                <h3 className="landing-feature-title">{item.title}</h3>
                <p>{item.text}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className="landing-section brand-container" aria-labelledby="pricing">
          <h2 id="pricing" className="display display--h2">Priced by emails, not seats</h2>
          <p className="landing-section-lede">Every plan includes Send to Klaviyo, unlimited brands and unlimited teammates. Yearly billing gives two months free.</p>
          <ul className="landing-plans">
            {PLANS.map(plan => (
              <li key={plan.name} className="panel landing-plan">
                <h3 className="display display--h3">{plan.name}</h3>
                <p className="landing-plan-price"><span>{plan.price}</span> a month</p>
                <p className="landing-plan-emails">{plan.emails}</p>
                <p className="landing-plan-note">{plan.note}</p>
              </li>
            ))}
          </ul>
          <p className="landing-section-foot">Need more, or a model trained on your own designs? <a className="text-link" href="mailto:jordan@sliceme.io">Talk to us about Enterprise</a></p>
        </section>

        <section className="landing-section brand-container landing-faq-wrap" aria-labelledby="faq">
          <h2 id="faq" className="display display--h2">Questions</h2>
          <div className="landing-faq">
            {FAQ.map(item => (
              <details key={item.q} className="landing-faq-item">
                <summary>{item.q}</summary>
                <p>{item.a}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="landing-close brand-container">
          <h2 className="display display--h2">Start with 10 free emails a month</h2>
          <Link to="/register" className="btn btn--quiet btn--lg">Start free</Link>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
