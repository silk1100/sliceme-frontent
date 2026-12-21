import { Link } from 'react-router-dom';
import SiteFooter from '../components/SiteFooter';
import './Landing.css';

export default function Landing() {
  return (
    <div className="landing">
      <header><Link to="/" className="logo" aria-label="SLICE home">SLICE</Link></header>

      <main>
        <h1 className="headline">Turn email designs into export ready assets</h1>
      </main>

      <nav className="landing-cta" aria-label="Account">
        <div className="cta-row">
          <span className="arrow"></span>
          <Link to="/register" className="cta-link">Sign Up</Link>
          <span className="divider">|</span>
          <Link to="/login" className="cta-link">Login</Link>
        </div>
      </nav>

      <SiteFooter tone="light" />
    </div>
  );
}