# SLICE design system

Locked on December 21, 2026. This file is the source of truth for how SLICE
looks and reads. It overrides habit, older page styles and any outside design
skill. The reference implementation is the landing page
(`src/pages/Landing.jsx`, `src/pages/Landing.css`, `src/components/SliceDemo.*`).

## The idea

SLICE cuts email designs into pieces. The brand is a brown worktable with a
dotted grid, wide confident type, and one bright thing: the blue cut line.

- Character: confident, exact, a little playful.
- Signature: the blue cut line with its round handle. It appears where cuts
  are shown and on the primary action, and nowhere else as decoration.
- No symbol next to the name on marketing and sign-in pages. The wordmark is
  the logo. (The diamond mark stays as the browser tab icon and may stay in
  the app's narrow sidebar, where a wordmark does not fit.)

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
  say SLICE does not.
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
- At most one entrance per page (on the landing page, the cut lines draw
  in). Everything has a `prefers-reduced-motion` fallback and is visible
  without it.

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

- Marketing pages show the product, not decoration. The sample email in
  `SliceDemo` is built in code and belongs to SLICE. Never ship a client's
  or another brand's email design as a sample.

## Keep these working

Every page must still pass what already shipped: accessibility (axe: 0
issues, keyboard reachable, one h1), the legal links in the footer, the
agreement notice above "Create account", and the auto-renewal note beside
each Upgrade button. Restyle them; do not remove or reword them.

## Rollout: pages still on the old look

Convert in this order. For each page: use `.brand-page` and the shared
blocks, replace typed colours, fonts and off-scale spacing with tokens, set
labels and buttons in sentence case, then screenshot at 1440, 1280 and 390
wide and run the accessibility check.

1. Sign-in group: Login, Register, ForgotPassword, ResetPassword,
   AuthCallback (wordmark top left, form in a centred column, pill buttons).
2. SiteFooter (drop the middle-dot separators; use spacing) and the Legal
   pages and 404.
3. App shell: Sidebar, then Projects, Account, Billing.
4. Editor last, and carefully: restyle the chrome only. Do not change
   slicing behaviour, cut handles' keyboard support, or the canvas.

Work happens on the `feat/redesign` branch. Nothing goes to `master` until
Jordan says "go live".
