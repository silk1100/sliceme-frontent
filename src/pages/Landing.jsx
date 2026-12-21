import { Link } from 'react-router-dom';
import SiteFooter from '../components/SiteFooter';
import SliceDemo from '../components/SliceDemo';
import './Landing.css';

const STEPS = [
  { title: 'Upload', text: 'Drag in a PNG or JPG, or several at once' },
  { title: 'Review', text: 'Check the cuts SLICE placed and move any of them' },
  { title: 'Export', text: 'Download every slice in one ZIP' },
];

export default function Landing() {
  return (
    <div className="landing brand-page">
      <header className="landing-header brand-container">
        <Link to="/" className="wordmark" aria-label="SLICE home">SLICE</Link>
        <nav className="landing-nav" aria-label="Account">
          <Link to="/login" className="nav-link">Log in</Link>
          <Link to="/register" className="btn btn--primary">Start free</Link>
        </nav>
      </header>

      <main className="landing-main brand-container">
        <section className="landing-hero">
          <h1 className="display display--h1">Email designs, cut clean</h1>
          <p className="lede">
            Drop in a design. SLICE finds every section, you fine-tune the cuts, then export the pieces.
          </p>
          <div className="landing-actions">
            <Link to="/register" className="btn btn--primary btn--lg">Slice your first design</Link>
            <a href="#how" className="text-link">How it works</a>
          </div>
        </section>

        <div className="landing-demo"><SliceDemo /></div>

        <section className="landing-steps rule-top" id="how" aria-label="How it works">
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

      <SiteFooter tone="dark" />
    </div>
  );
}
