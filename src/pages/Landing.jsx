import { Link } from 'react-router-dom';
import MarketingHeader from '../components/MarketingHeader';
import SiteFooter from '../components/SiteFooter';
import SliceReel from '../components/SliceReel';
import './Landing.css';

const STEPS = [
  { title: 'Upload', text: 'Drag in a PNG or JPG, or several at once' },
  { title: 'Review', text: 'Check the cuts SLICE placed and move any of them' },
  { title: 'Export', text: 'Download every slice in one ZIP' },
];

export default function Landing() {
  return (
    <div className="landing brand-page">
      <MarketingHeader />

      <main className="landing-main brand-container">
        <section className="landing-hero">
          <h1 className="display display--h1">Email designs, cut clean</h1>
          <p className="lede">
            Drop in a design. SLICE finds every section, you fine-tune the cuts, then export the pieces.
          </p>
          <div className="landing-actions">
            <Link to="/register" className="btn btn--primary btn--lg">Slice your first design</Link>
            <Link to="/how-it-works" className="text-link">Try the editor</Link>
          </div>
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
      </main>

      <SiteFooter />
    </div>
  );
}
