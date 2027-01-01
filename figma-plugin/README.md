# SLICE: Figma to Klaviyo Templates (Figma plugin)

Select an email frame in Figma, see SLICE's cuts, then send it to Klaviyo as a
drag-and-drop template or open the project in the SLICE editor.

## Layout

- `manifest.json`: what Figma reads. Network access is limited to SLICE's API.
- `src/code.js`: document side (Figma's sandbox): selection, frame export,
  the sign-in key in Figma's private storage, opening links.
- `src/ui/`: the panel (React). It imports the web app's own slicing code
  (`src/features/slicer`), so cuts match the editor exactly. Never copy that code here.
- `build.mjs`: builds `dist/code.js` and `dist/ui.html` (one self-contained file).

## Build and try it

    node figma-plugin/build.mjs

Then in the Figma desktop app: Plugins > Development > Import plugin from
manifest, and pick `figma-plugin/manifest.json`. No Figma review is needed for this.

`VITE_API_URL` and `VITE_SITE_URL` override the production addresses for local testing.

## Needs from the backend

The sign-in and plugin-token routes (`/figma/auth/*`, backend branch
`jordan/figma-plugin-auth`) and the site's `/figma/connect` page must be live
before sign-in works.

## Sign-in

The plugin never sees a password. It opens `/figma/connect` in the browser,
the signed-in person approves, and the plugin receives a key that only works
on the routes the plugin uses. Sign out in the panel revokes it.

## Before publishing

- Replace `id` in `manifest.json` with the id Figma assigns on first publish.
- Listing assets: 128 x 128 icon, 1920 x 1080 cover.

## Update design
A frame remembers the SLICE project it was sliced into (plugin data `slice.taskId` in the Figma file). Selecting it again offers **Update in SLICE**: the plugin exports the edited frame, loads the project's design and slices, moves the cuts with `src/features/slicer/designUpdate.js` and sends the new design to `POST /predictions/{task_id}/design`. Free, 3 per project; a mostly different frame, a deleted project or a fourth update asks for **Slice as a new email**. Needs backend `jordan/design-update` and the plugin routes on `jordan/figma-plugin-auth`.
