// Email platforms a brand can be on, and what sending to each one does.
// Klaviyo gets a drag-and-drop template; Braze and Mailchimp get the slices
// in their image library, with alt text and links to copy.
export const PLATFORMS = {
  klaviyo: {
    label: 'Klaviyo',
    action: 'Create template',
    sending: 'Sending to Klaviyo',
    summary: 'Creates a drag-and-drop template'
  },
  braze: {
    label: 'Braze',
    action: 'Send images to Braze',
    sending: 'Adding images to Braze',
    library: 'media library',
    summary: 'Adds the slices to the media library, in order'
  },
  mailchimp: {
    label: 'Mailchimp',
    action: 'Send images to Mailchimp',
    sending: 'Adding images to Mailchimp',
    library: 'File Manager',
    summary: 'Adds the slices to a new File Manager folder, in order'
  }
};

export const platformOf = brand => PLATFORMS[brand?.provider] || PLATFORMS.klaviyo;
export const sendsImages = brand => brand?.provider === 'braze' || brand?.provider === 'mailchimp';
