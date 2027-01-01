// Messages between the panel and the document side (src/code.js).
let counter = 0;
const waiting = new Map();
const listeners = new Set();

window.addEventListener('message', event => {
  const message = event.data?.pluginMessage;
  if (!message) return;
  if (message.request && waiting.has(message.request)) {
    const { resolve, reject } = waiting.get(message.request);
    waiting.delete(message.request);
    if (message.type === 'failed') reject(new Error(message.message));
    else resolve(message);
    return;
  }
  listeners.forEach(listener => listener(message));
});

export const post = message => parent.postMessage({ pluginMessage: message }, '*');
export const onMessage = listener => { listeners.add(listener); return () => listeners.delete(listener); };
export const openExternal = url => post({ type: 'open', url });

export function ask(message) {
  const request = `r${++counter}`;
  return new Promise((resolve, reject) => {
    waiting.set(request, { resolve, reject });
    post({ ...message, request });
  });
}
