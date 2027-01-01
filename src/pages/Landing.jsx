import { Link } from 'react-router-dom';
import MarketingHeader from '../components/MarketingHeader';
import SiteFooter from '../components/SiteFooter';
import SliceReel from '../components/SliceReel';
import ModelScan from '../components/ModelScan';
import SendSequence from '../components/SendSequence';
import PlanPicker from '../components/PlanPicker';
import Reveal from '../components/Reveal';
import { LANDING_FAQ as FAQ } from '../lib/landingFaq';
import './Landing.css';

const STEPS = [
  { title: 'Upload', text: 'Drag in a PNG or JPG of the email, or several at once' },
  { title: 'Review', text: 'Check the cuts SLICE placed and move any of them' },
  { title: 'Send', text: 'Build a Klaviyo template, add the slices to Braze or Mailchimp, or download one ZIP' },
];

const RULES = [
  { title: 'Product rows become columns', text: 'It finds the gutters between products and splits the row, whether that’s two across or four.' },
  { title: 'Grids stay whole', text: 'When a grid runs several rows deep, every row gets the same columns, including rows a simpler tool would miss.' },
  { title: 'Paragraphs are left alone', text: 'Gaps between lines of text aren’t cuts. Copy stays in one piece.' },
  { title: 'The logo gets its own slice', text: 'A brand bar sitting on top of the hero is cut away, so it can link home.' },
];

const FEATURES = [
  { title: 'Alt text written for you', text: 'Each slice gets the words printed on it. Photos without words get the email’s name.' },
  { title: 'Smaller files', text: 'JPG for photos, PNG for flat artwork, picked per slice.' },
  { title: 'One link per brand', text: 'Set a default link once. Every slice without its own goes there.' },
  { title: 'Safe client connections', text: 'Klaviyo connects through its own sign-in. Braze and Mailchimp keys are stored encrypted and never shown again.' },
];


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
            <p className="landing-platforms">Klaviyo, Braze and Mailchimp · ZIP for anything else · 10 free emails a month, no card</p>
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

        <section className="landing-section brand-container" aria-labelledby="model">
          <ModelScan />
        </section>

        <section className="landing-section brand-container" aria-labelledby="rules">
          <Reveal>
            <h2 id="rules" className="display display--h2">It makes the calls a designer would</h2>
          </Reveal>
          <ul className="landing-rules">
            {RULES.map((rule, i) => (
              <Reveal as="li" key={rule.title} delay={i * 90}>
                <span className="landing-rule-cut" aria-hidden="true" />
                <h3 className="landing-feature-title">{rule.title}</h3>
                <p>{rule.text}</p>
              </Reveal>
            ))}
          </ul>
        </section>

        <section className="landing-section brand-container" aria-labelledby="send">
          <div className="landing-send">
            <div>
              <Reveal>
                <h2 id="send" className="display display--h2">Then it builds the email in Klaviyo</h2>
                <p className="landing-section-lede">One click creates a drag-and-drop template: an image block per slice, columns where the design has them, ready to edit and send.</p>
              </Reveal>
              <ul className="landing-features">
                {FEATURES.map((item, i) => (
                  <Reveal as="li" key={item.title} delay={i * 90}>
                    <h3 className="landing-feature-title">{item.title}</h3>
                    <p>{item.text}</p>
                  </Reveal>
                ))}
              </ul>
              <p className="landing-section-foot"><Link className="text-link" to="/guides/klaviyo">Read the Klaviyo setup guide</Link>. On Braze or Mailchimp? SLICE adds the slices to its image library, in order. Anywhere else, download every slice in one ZIP.</p>
            </div>
            <SendSequence />
          </div>
        </section>

        <section className="landing-section brand-container" aria-labelledby="pricing">
          <Reveal>
            <h2 id="pricing" className="display display--h2">Priced by emails, not seats</h2>
            <p className="landing-section-lede">Every plan includes sending to Klaviyo, Braze and Mailchimp, unlimited brands and unlimited teammates. Yearly billing gives two months free.</p>
          </Reveal>
          <PlanPicker />
          <p className="landing-section-foot">Need more, or a model trained on your own designs? <a className="text-link" href="mailto:support@sliceme.io">Talk to us about Enterprise</a></p>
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
