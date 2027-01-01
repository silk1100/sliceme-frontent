// After sending to Braze or Mailchimp: the slices are in the brand's image
// library, in order. Each one's alt text and link, ready to copy into the
// platform's editor.
import { useState } from 'react';

function CopyButton({ text, label }) {
  const [copied, setCopied] = useState(false);
  if (!text) return null;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch { /* clipboard unavailable */ }
  };
  return (
    <button type="button" className="sent-copy" onClick={copy} aria-label={`${label}: ${text}`}>
      {copied ? 'Copied' : label}
    </button>
  );
}

export default function SentImages({ assets }) {
  return (
    <ol className="sent-images">
      {assets.map(asset => (
        <li key={asset.name}>
          <span className="sent-name">{asset.name}</span>
          <span className="sent-alt">{asset.alt ? `“${asset.alt}”` : 'No alt text'}</span>
          <span className="sent-actions">
            <CopyButton text={asset.alt} label="Copy alt" />
            <CopyButton text={asset.href} label="Copy link" />
          </span>
        </li>
      ))}
    </ol>
  );
}
