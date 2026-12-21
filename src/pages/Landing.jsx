import { Link } from 'react-router-dom';
import SiteFooter from '../components/SiteFooter';
import './Landing.css';

export default function Landing() {
  return (
    <div className="landing">
      <Link to="/" className="logo" aria-label="SLICE home">SLICE</Link>

      <main>
        <h1 className="headline">Turn email designs into export ready assets</h1>
      </main>

      <div className="landing-cta">
        <div className="cta-row">
          <span className="arrow"></span>
          <Link to="/register" className="cta-link">Sign Up</Link>
          <span className="divider">|</span>
          <Link to="/login" className="cta-link">Login</Link>
        </div>
      </div>

      <SiteFooter tone="light" />
    </div>
  );
}