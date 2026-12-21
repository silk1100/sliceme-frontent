// Header for public marketing pages: wordmark, How it works, Log in, Start free.
import { Link, NavLink } from 'react-router-dom';
import './MarketingHeader.css';

export default function MarketingHeader() {
  return (
    <header className="mkt-header brand-container">
      <Link to="/" className="wordmark" aria-label="SLICE home">SLICE</Link>
      <nav className="mkt-nav" aria-label="Main">
        <NavLink to="/how-it-works" className="nav-link">How it works</NavLink>
        <Link to="/login" className="nav-link">Log in</Link>
        <Link to="/register" className="btn btn--primary">Start free</Link>
      </nav>
    </header>
  );
}
