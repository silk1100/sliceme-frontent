/* global figma, __html__ */
// SLICE Figma plugin, document side. Plain older-style JavaScript on purpose:
// Figma's sandbox doesn't accept every newer syntax (no object spread).
// SLICE Figma plugin, document side. Runs in Figma's sandbox: it can read the
// selection, export a frame and keep the sign-in key on this computer. All
// network calls and drawing happen in the panel (src/ui).
figma.showUI(__html__, { width: 380, height: 680, themeColors: false });

const TOKEN_KEY = 'slice.pluginToken';
const EXPORTABLE = ['FRAME', 'COMPONENT', 'INSTANCE', 'GROUP', 'SECTION'];
const MAX_EXPORT_WIDTH = 1600; // px; email designs are 600 to 700 wide, exported at 2x

const MAX_FRAMES = 10; // frames sliced in one go
const TASK_KEY = 'slice.taskId'; // the SLICE project a frame was sliced into (kept in the Figma file)

function selection() {
  const nodes = figma.currentPage.selection;
  const frames = [];
  for (let i = 0; i < nodes.length && frames.length < MAX_FRAMES; i++) {
    const node = nodes[i];
    if (EXPORTABLE.includes(node.type)) {
      frames.push({ id: node.id, name: node.name, width: Math.round(node.width), height: Math.round(node.height), taskId: node.getPluginData(TASK_KEY) || null });
    }
  }
  return { count: nodes.length, frames: frames };
}

function exportSettings(node) {
  if (node.width * 2 <= MAX_EXPORT_WIDTH) return { format: 'PNG', constraint: { type: 'SCALE', value: 2 } };
  if (node.width <= MAX_EXPORT_WIDTH) return { format: 'PNG', constraint: { type: 'SCALE', value: 1 } };
  return { format: 'PNG', constraint: { type: 'WIDTH', value: MAX_EXPORT_WIDTH } };
}

figma.on('selectionchange', () => figma.ui.postMessage(Object.assign({ type: 'selection' }, selection())));

figma.ui.onmessage = async message => {
  try {
    if (message.type === 'ready') {
      const token = await figma.clientStorage.getAsync(TOKEN_KEY);
      figma.ui.postMessage(Object.assign({ type: 'boot', token: token || null }, selection()));
    } else if (message.type === 'set-token') {
      if (message.token) await figma.clientStorage.setAsync(TOKEN_KEY, message.token);
      else await figma.clientStorage.deleteAsync(TOKEN_KEY);
    } else if (message.type === 'open') {
      figma.openExternal(message.url);
    } else if (message.type === 'export') {
      const node = await figma.getNodeByIdAsync(message.id);
      if (!node || !EXPORTABLE.includes(node.type)) throw new Error('That frame is no longer there. Select it again.');
      const bytes = await node.exportAsync(exportSettings(node));
      figma.ui.postMessage({ type: 'exported', request: message.request, name: node.name, bytes });
    } else if (message.type === 'remember') {
      // Which SLICE project this frame went to, so editing the frame later
      // updates that project instead of slicing a new email.
      const node = await figma.getNodeByIdAsync(message.id);
      if (node && EXPORTABLE.includes(node.type)) node.setPluginData(TASK_KEY, message.taskId || '');
      figma.ui.postMessage(Object.assign({ type: 'selection' }, selection()));
    } else if (message.type === 'notify') {
      figma.notify(String(message.text).slice(0, 120));
    }
  } catch (error) {
    figma.ui.postMessage({ type: 'failed', request: message.request, message: error && error.message ? error.message : 'Something went wrong in Figma.' });
  }
};
