# SLICE design system

Locked on December 21, 2026. This file is the source of truth for how SLICE
looks and reads. It overrides habit, older page styles and any outside design
skill. The reference implementation is the landing page
(`src/pages/Landing.jsx`, `src/pages/Landing.css`, `src/components/SliceReel.*`).

## The idea

SLICE cuts email designs into pieces. The brand is a brown worktable with a
dotted grid, wide confident type, and one bright thing: the blue cut line.

- Character: confident, exact, a little playful.
- Signature: the blue cut line with its round handle. It appears where cuts
  are shown and on the primary action, and nowhere else as decoration.
- No symbol next to the name on marketing and sign-in pages. The wordmark is
  the logo, including at the top of the app's sidebar (set small to fit the
  rail). The diamond mark is used only as the browser tab icon.

## Files

- `src/styles/tokens.css`: every colour, font, size, space, radius and motion
  value. The block marked "Brand system" is what new work uses. Older tokens
  above it stay only so unconverted pages keep working.
- `src/styles/brand.css`: shared building blocks (`.brand-page`,
  `.brand-container`, `.wordmark`, `.display`, `.lede`, `.btn`, `.text-link`,
  `.nav-link`, `.brand-field`, `.panel`, `.rule-top`). Use these before
  writing new CSS. Add a new shared block here when two pages need it.
- Page CSS files hold layout only, and read everything from tokens.

## Colour

- Ground: brown, `--surface` (#725656), with the dotted grid
  (`.brand-page`). Raised panels `--surface-raised`, wells `--surface-sunk`.
- Cream (`--ink`, #F4EFDC) is for text and hairlines only. No cream page
  backgrounds. Secondary text is `--ink-dim`.
- One accent: `--accent` (#00A6F4). It marks the single primary action on a
  screen, the current selection, and cut lines. Text on it is `--on-accent`.
- Status text: `--ok-text`, `--info-text`, `--error-text`. The green
  (`--slice-green`) is for success and the current plan only.
- Borders are hairlines: `--line`, or `--line-strong` on controls.
- No gradients, glows, coloured shadows or pure white. Every text colour
  must reach 4.5:1 on its background.
- No colour or font is typed into a page stylesheet. If a value is missing,
  add a token.

## Type

- Display: Unbounded (`--font-display`), weight 600 for h1 and h2, 500 for
  h3 and the wordmark. Sentence case, tight tracking only at large sizes.
- Everything else: Geist (`--font-body`), weights 400 and 500.
- Both fonts are self-hosted through `@fontsource-variable/*`. Never load a
  font, script or image from another site: the Privacy and Cookie policies
  say SLICE does not. The two exceptions, named in both policies, are
  the Umami statistics script (`src/lib/analytics.js`) and, only after the
  visitor accepts, Microsoft Clarity (`src/lib/recording.js`).
- Sizes come from the scale: `--text-xs` 13, `--text-sm` 15, `--text-base`
  17, `--text-lg` 21, `--text-h3` 20, `--text-h2` 32, `--text-h1` fluid.
  Body text is never below 15px; 13px is for meta only.
- Never: ALL CAPS labels or buttons, added letter spacing on small text,
  italics for emphasis, bold above 600, the old ABC Oracle / Georgia serif.

## Space and shape

- Spacing uses the 4px scale only: `--space-1` to `--space-20`.
- Page width: `.brand-container` (max 1280, fluid gutters).
- Radius: buttons are pills (`--radius-pill`); fields, tags and small
  controls 8 (`--radius-field`); panels and cards 12 (`--radius-panel`).
- Touch targets are at least 44px tall.

## Components

- Buttons: `.btn .btn--primary` (blue pill, one per screen),
  `.btn .btn--quiet` (outlined pill) for everything else, `.btn--lg` for the
  hero. Disabled buttons change colour, not just opacity.
- Links: `.text-link` in running text, `.nav-link` in navigation.
- Fields: `.brand-field`, with a visible label or an `aria-label`.
- Panels: `.panel`. Never a panel inside a panel.
- Icons: line icons, one stroke width, coloured like their text. No emoji.
- Focus: every interactive element shows the 2px blue ring at once.

## Motion

- Only colour, opacity and transform animate, using `--ease` with
  `--dur-fast` (feedback) or `--dur` (entrances). Never `transition: all`.
- Pages inside the app: at most one entrance per page. The landing page
  (Jordan, 2027-01-01) may do more, to show the product working: sections
  fade up once as they scroll in (`Reveal`), the model section is driven by
  the visitor's scrolling (`ModelScan`), and the send example plays once
  (`SendSequence`, under 5 seconds, with Replay). Anything that moves on its
  own for more than 5 seconds has a pause button. Everything has a
  `prefers-reduced-motion` fallback and is visible without it and without
  JavaScript.

## Words

- Plain and specific: say what SLICE does. Sentence case, no exclamation
  marks, no trailing full stop on headings, labels or buttons.
- Never invent a number, customer count, speed claim, review or logo. Use
  real product facts (free plan: 10 designs a month, no card; six section
  types; one ZIP) or leave it out.
- Buttons say what happens: "Slice your first design", "Log in",
  "Start free".
- The product name is SLICE, in capitals, everywhere.

## Pictures

- Marketing pages show the product, not decoration. The landing reel
  (`SliceReel`) cycles four sample emails for invented brands, each with
  the cuts SLICE really made on it. They belong to SLICE; their sources
  and the script that rebuilds them are in `tools/sample-emails/`.
- Never ship a client's or another brand's email design as a sample
  without their written permission.

## Keep these working

Every page must still pass what already shipped: accessibility (axe: 0
issues, keyboard reachable, one h1), the legal links in the footer, the
agreement notice above "Create account", and the auto-renewal note beside
each Upgrade button. Restyle them; do not remove or reword them.

## Rollout status

Done on `feat/redesign` (December 21, 2026): landing, all sign-in pages
(shared `AuthLayout`), footer, legal pages, 404, sidebar, Projects, Account,
Billing and its return page, and the editor chrome. Every page passes the
accessibility check at 1440, 1280 and 390 wide.

Deliberate exceptions (do not "fix" these):

- The sample emails in `src/assets/samples` have their own brand colours
  and fonts. They are the content being sliced, not SLICE's look.
- The editor's canvas overlay (cut handles, slice type chips, column
  dividers, magnifier) keeps its original sizes so placing cuts feels the
  same. Only its colours and type were brought onto tokens.
- The coloured dots and canvas chips use the per-section-type colours from
  the slicer, so types stay recognisable on the design.
- Legal text is unchanged word for word.

Not converted because nothing uses them: `src/components/DeleteModal.*` and
`src/legacy/Catalog.*`. Delete them or convert them before reusing them.

New pages: start from `.brand-page`, `AuthLayout` (sign-in style pages) or
the Account page (signed-in pages with the sidebar), and reuse the blocks
in `brand.css`. Nothing goes to `master` until Jordan says "go live".
