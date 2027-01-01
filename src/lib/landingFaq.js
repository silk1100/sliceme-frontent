// Homepage questions. Shown on the landing page and published to search
// engines as FAQ structured data (tools/prerender.mjs), so keep both true.
export const LANDING_FAQ = [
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
    q: 'Does it work with Braze, Mailchimp or other platforms?',
    a: 'Yes. Connect Braze or Mailchimp with an API key and SLICE adds the slices to its media library or File Manager, in order. For any other platform, download the slices as one ZIP, with a file that lists each slice’s position.',
  },
  {
    q: 'How are emails counted?',
    a: 'Each design you upload is one email. Editing the cuts, downloading and sending to Klaviyo again cost nothing extra. Every plan includes unlimited brands and teammates.',
  },
];
