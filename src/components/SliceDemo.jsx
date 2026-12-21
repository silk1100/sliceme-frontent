// A sample email design shown mid-slice, built in code so SLICE owns it.
// Decorative: one image for screen readers, described by its label.
import './SliceDemo.css';

const SECTIONS = ['Logo', 'Hero', 'Body', 'Product', 'CTA'];

export default function SliceDemo() {
  return (
    <div
      className="slice-demo"
      role="img"
      aria-label="A sample email design split by blue cut lines into five slices: logo, hero, body, product and call to action"
    >
      <div className="slice-demo-bar" aria-hidden="true">Sample email.png, {SECTIONS.length} slices</div>
      <div className="slice-demo-email" aria-hidden="true">
        <div className="demo-sec demo-logo"><span className="demo-tag">Logo</span>Your brand</div>
        <div className="demo-cut" />
        <div className="demo-sec demo-hero">
          <span className="demo-tag">Hero</span>
          <span className="demo-hero-sun" />
          <span className="demo-hero-title">Summer sale</span>
          <span className="demo-hero-sub">Up to 30% off</span>
        </div>
        <div className="demo-cut" />
        <div className="demo-sec demo-body">
          <span className="demo-tag">Body</span>
          New arrivals are here. Shop the edit before it sells out.
        </div>
        <div className="demo-cut" />
        <div className="demo-sec demo-products">
          <span className="demo-tag">Product, 2 columns</span>
          <div className="demo-product"><span className="demo-swatch demo-swatch--a" />Linen shirt</div>
          <span className="demo-col-cut" />
          <div className="demo-product"><span className="demo-swatch demo-swatch--b" />Canvas tote</div>
        </div>
        <div className="demo-cut" />
        <div className="demo-sec demo-cta"><span className="demo-tag">CTA</span><span className="demo-button">Shop now</span></div>
      </div>
    </div>
  );
}
