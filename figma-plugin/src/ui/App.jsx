// SLICE Figma plugin panel: sign in, slice the selected frame, preview the
// cuts, then send to Klaviyo or open the project in SLICE. The cuts come from
// the same code the web editor uses (src/features/slicer), so the preview,
// the editor and Klaviyo always agree.
import { useCallback, useEffect, useRef, useState } from 'react';
import { classOf } from '../../../src/features/slicer/classes';
import { carryDetections, carrySlices } from '../../../src/features/slicer/designUpdate';
import { proposeSlices, slicesFromSaved, toSavePayload } from '../../../src/features/slicer/geometry';
import { buildKlaviyoSend } from '../../../src/features/slicer/klaviyoExport';
import { fitForUpload } from '../../../src/lib/uploadImage';
import { platformOf, sendsImages } from '../../../src/lib/platforms';
import * as api from './api';
import { ask, onMessage, openExternal, post } from './figma';

const SLICING = { tol: 12, minRun: 26 };
const POLL_MS = 1500;
const SIGN_IN_POLL_MS = 2000;
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

function loadCanvas(blob) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      canvas.getContext('2d', { willReadFrequently: true }).drawImage(img, 0, 0);
      resolve({ canvas, url });
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Couldn’t read the exported frame.')); };
    img.src = url;
  });
}

function sliceLabel(m) {
  const columns = (m.xCuts?.length || 0) + 1;
  return columns > 1 ? `${classOf(m.cls).name}, ${columns} columns` : classOf(m.cls).name;
}

function Preview({ project, onToggle }) {
  const { url, width, height, cuts, meta } = project;
  const bounds = [0, ...cuts, height];
  const changed = new Set(project.changed || []); // after an update
  return (
    <div className="pv" style={{ aspectRatio: `${width} / ${height}` }}>
      <img src={url} alt="" />
      {meta.map((m, i) => (
        <button
          key={bounds[i]}
          type="button"
          className={`pv-slice ${m.excluded ? 'is-out' : ''}`}
          style={{ top: `${(bounds[i] / height) * 100}%`, height: `${((bounds[i + 1] - bounds[i]) / height) * 100}%` }}
          aria-pressed={!m.excluded}
          aria-label={`${sliceLabel(m)}${changed.has(i) ? ', changed' : ''}: ${m.excluded ? 'left out' : 'included'}`}
          onClick={() => onToggle(i)}
        >
          {i > 0 && <span className="pv-cut" />}
          {(m.xCuts || []).map(x => <span key={x} className="pv-col" style={{ left: `${(x / width) * 100}%` }} />)}
          <span className="pv-tag">{sliceLabel(m)}{changed.has(i) ? ' · changed' : ''}{m.excluded ? ' · left out' : ''}</span>
        </button>
      ))}
    </div>
  );
}

export default function App() {
  const [phase, setPhase] = useState('boot'); // boot | signedOut | signingIn | home | slicing | preview | sending | sent
  const [selection, setSelection] = useState({ count: 0, frames: [] });
  const [account, setAccount] = useState(null); // { email, left, total }
  const [brands, setBrands] = useState({ list: [], canManage: false });
  const [brandId, setBrandId] = useState('');
  const [link, setLink] = useState('');
  const [projects, setProjects] = useState([]); // one per sliced frame
  const [at, setAt] = useState(0); // which project the preview shows
  const [step, setStep] = useState('');
  const [error, setError] = useState('');
  const [results, setResults] = useState([]); // one per project after a send
  const run = useRef(0); // cancels polling loops when the person moves on

  const usable = brands.list.filter(brand => brand.status === 'connected');
  const brand = usable.find(b => String(b.id) === String(brandId)) || usable[0] || null;
  const frames = selection.frames;
  const project = projects[Math.min(at, projects.length - 1)] || null;
  const many = projects.length > 1;
  const includedOf = p => p.meta.filter(m => !m.excluded).length;
  const sendable = projects.filter(p => includedOf(p) > 0);
  const platform = platformOf(brand);
  const images = sendsImages(brand);

  const clearProjects = useCallback(() => {
    setProjects(list => { list.forEach(p => URL.revokeObjectURL(p.url)); return []; });
    setAt(0);
    setResults([]);
  }, []);

  const signedOut = useCallback(() => {
    run.current += 1;
    api.setToken(null);
    post({ type: 'set-token', token: null });
    setAccount(null);
    clearProjects();
    setPhase('signedOut');
  }, [clearProjects]);

  const fail = useCallback((err, back) => {
    if (err?.status === 401) { signedOut(); setError('Your sign-in ended. Sign in again.'); return; }
    setError(err?.message || 'Something went wrong. Try again.');
    if (back) setPhase(back);
  }, [signedOut]);

  const loadBrands = useCallback(async () => {
    const data = await api.getBrands();
    setBrands({ list: data.brands || [], canManage: Boolean(data.can_manage) });
    return data.brands || [];
  }, []);

  const refreshUsage = useCallback(async () => {
    const me = await api.getMe();
    setAccount({ email: me.email, total: me.monthly_quota_total, left: Math.max(0, me.monthly_quota_total - me.monthly_quota_used) });
  }, []);

  const loadAccount = useCallback(() => Promise.all([refreshUsage(), loadBrands()]), [refreshUsage, loadBrands]);

  // Boot: the document side sends the saved key and the current selection.
  useEffect(() => {
    const off = onMessage(async message => {
      if (message.type === 'selection') setSelection({ count: message.count, frames: message.frames || [] });
      if (message.type === 'boot') {
        setSelection({ count: message.count, frames: message.frames || [] });
        if (!message.token) { setPhase('signedOut'); return; }
        api.setToken(message.token);
        try {
          await loadAccount();
          api.prewarm();
          setPhase('home');
        } catch (err) {
          if (err?.status === 401) signedOut();
          else { setError(err.message); setPhase('signedOut'); }
        }
      }
    });
    post({ type: 'ready' });
    return off;
  }, [loadAccount, signedOut]);

  const signIn = async () => {
    setError('');
    const mine = ++run.current;
    try {
      const started = await api.startSignIn();
      openExternal(started.url);
      setPhase('signingIn');
      const until = Date.now() + started.expires_in * 1000;
      while (run.current === mine && Date.now() < until) {
        await wait(SIGN_IN_POLL_MS);
        if (run.current !== mine) return;
        const answer = await api.collectToken(started.device_code);
        if (answer.status === 'ready') {
          api.setToken(answer.token);
          post({ type: 'set-token', token: answer.token });
          await loadAccount();
          api.prewarm();
          setPhase('home');
          return;
        }
      }
      if (run.current === mine) { setError('That sign-in link expired. Try again.'); setPhase('signedOut'); }
    } catch (err) {
      if (run.current === mine) { setError(err.message); setPhase('signedOut'); }
    }
  };

  const signOut = async () => {
    await api.signOut().catch(() => null);
    signedOut();
  };

  // One frame: export, upload (one email), wait for the model, place the cuts.
  const sliceFrame = async (frame, mine, prefix) => {
    setStep(`${prefix}Exporting the frame`);
    const exported = await ask({ type: 'export', id: frame.id });
    const name = `${exported.name || 'Figma frame'}.png`;
    const fitted = await fitForUpload(new Blob([exported.bytes], { type: 'image/png' }), name, 'image/png');
    setStep(`${prefix}Finding the sections`);
    const { task_id: taskId } = await api.submitDesign(fitted.file);
    let detections = null;
    while (run.current === mine) {
      await wait(POLL_MS);
      const task = await api.getTask(taskId);
      if (task.status === 'SUCCESS' && task.result) { detections = task.result.detections; break; }
      if (task.status === 'FAILURE') throw new Error(task.error || 'Slicing failed and no email was used. Try again.');
    }
    if (run.current !== mine) return null;
    setStep(`${prefix}Placing the cuts`);
    const { canvas, url } = await loadCanvas(fitted.file);
    const proposal = proposeSlices(canvas, detections, SLICING);
    const next = { taskId, name, canvas, url, width: canvas.width, height: canvas.height, cuts: proposal.cuts, meta: proposal.meta };
    await api.saveSlices(taskId, toSavePayload(next.cuts, next.meta, next.width, next.height)).catch(() => null);
    post({ type: 'remember', id: frame.id, taskId });
    return next;
  };

  // A frame sliced before: update its SLICE project (free) with the edited
  // design, keeping the slices. Cuts below an edit move with the content.
  const updateFrame = async (frame, mine, prefix) => {
    setStep(`${prefix}Exporting the frame`);
    const exported = await ask({ type: 'export', id: frame.id });
    const name = `${exported.name || 'Figma frame'}.png`;
    const fitted = await fitForUpload(new Blob([exported.bytes], { type: 'image/png' }), name, 'image/png');
    setStep(`${prefix}Finding your slices`);
    const taskId = frame.taskId;
    let stored;
    try {
      stored = await api.getProject(taskId);
    } catch (err) {
      if (err?.status === 404) throw Object.assign(new Error('Its SLICE project was deleted.'), { code: 'gone' });
      throw err;
    }
    const before = await loadCanvas(await api.getDesign(taskId));
    URL.revokeObjectURL(before.url);
    const old = before.canvas;
    const results = stored.results || {};
    const saved = slicesFromSaved(results.slices, old.width, old.height) || proposeSlices(old, results.detections, SLICING);
    if (run.current !== mine) return null;
    setStep(`${prefix}Moving the cuts`);
    const { canvas, url } = await loadCanvas(fitted.file);
    const carried = carrySlices(old, canvas, saved.cuts, saved.meta);
    const form = new FormData();
    form.append('file', fitted.file);
    form.append('slices', JSON.stringify(toSavePayload(carried.cuts, carried.meta, canvas.width, canvas.height)));
    form.append('detections', JSON.stringify(carryDetections(results.detections, carried.shiftAt, canvas.width / old.width)));
    form.append('filename', name);
    try {
      await api.updateDesign(taskId, form);
    } catch (err) {
      URL.revokeObjectURL(url);
      throw err;
    }
    return { taskId, name, canvas, url, width: canvas.width, height: canvas.height, cuts: carried.cuts, meta: carried.meta, changed: carried.changed, updated: true };
  };

  // asNew: slice every frame as a new email, even ones sliced before.
  const slice = async (asNew = false) => {
    const list = frames;
    if (!list.length) return;
    setError('');
    clearProjects();
    const mine = ++run.current;
    setPhase('slicing');
    const done = [];
    let problem = null;
    for (let i = 0; i < list.length && run.current === mine; i++) {
      try {
        const prefix = list.length > 1 ? `Frame ${i + 1} of ${list.length}: ` : '';
        const next = list[i].taskId && !asNew ? await updateFrame(list[i], mine, prefix) : await sliceFrame(list[i], mine, prefix);
        if (next) done.push(next);
      } catch (err) {
        if (err?.status === 401) { fail(err); return; }
        // An update that can't happen: say why, in the plugin's words.
        const renew = {
          gone: 'Its SLICE project was deleted.',
          looks_new: 'Most of this frame is different from what you sliced before, so it counts as a new email.',
          update_limit: 'Its SLICE project has used its 3 free updates.'
        }[err?.code];
        problem = err?.status === 402
          ? 'You’ve used all your emails for this month. Upgrade your plan in SLICE to slice more.'
          : `${list.length > 1 ? `“${list[i].name}”: ` : ''}${renew ? `${renew} Use “Slice as a new email” instead.` : err?.message || 'Something went wrong.'}`;
        break;
      }
    }
    if (run.current !== mine) { done.forEach(p => URL.revokeObjectURL(p.url)); return; }
    refreshUsage().catch(() => null);
    if (problem) setError(done.length ? `${problem} The ${done.length === 1 ? 'frame' : `${done.length} frames`} before it ${done.length === 1 ? 'is' : 'are'} ready.` : problem);
    if (!done.length) { setPhase('home'); return; }
    setProjects(done);
    setAt(0);
    setPhase('preview');
  };

  const toggle = index => setProjects(list => list.map(p => (p === project ? { ...p, meta: p.meta.map((m, i) => (i === index ? { ...m, excluded: !m.excluded } : m)) } : p)));

  const save = p => api.saveSlices(p.taskId, toSavePayload(p.cuts, p.meta, p.width, p.height));

  const openInSlice = async p => {
    setError('');
    try {
      await save(p);
      openExternal(`${api.SITE_URL}/editor/${encodeURIComponent(p.taskId)}`);
    } catch (err) { fail(err); }
  };

  const send = async () => {
    if (!brand || !sendable.length) return;
    setError('');
    setPhase('sending');
    const href = link.trim();
    const out = [];
    for (let i = 0; i < sendable.length; i++) {
      const p = sendable[i];
      setStep(sendable.length > 1 ? `Sending ${i + 1} of ${sendable.length}` : 'Sending');
      try {
        const meta = href && !images ? p.meta.map(m => ({ ...m, href })) : p.meta;
        await save(p).catch(() => null);
        const { form } = await buildKlaviyoSend({ source: p.canvas, width: p.width, height: p.height, cuts: p.cuts, meta, filename: p.name, format: 'auto' });
        const answer = images ? await api.sendImages(brand.id, form) : await api.sendToKlaviyo(brand.id, form);
        out.push({ project: p, name: answer.name || p.name.replace(/\.png$/, ''), ...answer });
      } catch (err) {
        if (err?.status === 401) { fail(err); return; }
        if (!out.length && sendable.length === 1) { fail(err, 'preview'); return; }
        out.push({ project: p, name: p.name.replace(/\.png$/, ''), failed: err?.message || 'Couldn’t send this one.' });
        // Klaviyo's daily image limit or a lost connection stops the rest too.
        if (['klaviyo_image_limit', 'braze_image_limit', 'network'].includes(err?.code)) break;
      }
    }
    setResults(out.map(r => ({ ...r, brandName: brand.name, brand })));
    setPhase('sent');
  };

  const connectBrand = async () => {
    setError('');
    try {
      const { url } = await api.connectKlaviyo();
      openExternal(url);
      const mine = ++run.current;
      for (let i = 0; i < 90 && run.current === mine; i++) {
        await wait(SIGN_IN_POLL_MS);
        if (run.current !== mine) return;
        const list = await loadBrands().catch(() => []);
        if (list.some(b => b.status === 'connected')) return;
      }
    } catch (err) { fail(err); }
  };

  const startOver = () => {
    run.current += 1;
    clearProjects();
    setError('');
    setPhase('home');
  };

  const updates = frames.filter(f => f.taskId).length; // frames sliced before: updated for free
  const fresh = frames.length - updates;
  const short = fresh > (account?.left ?? Infinity);
  const shortAsNew = frames.length > (account?.left ?? Infinity);
  const sentOk = results.filter(r => !r.failed);

  return (
    <div className="app">
      <header className="app-head">
        <span className="wordmark">SLICE</span>
        {account && <span className="app-left">{account.left} of {account.total} emails left</span>}
      </header>

      <main className="app-main">
        {error && <p className="app-error" role="alert">{error}</p>}

        {phase === 'boot' && <p className="app-note" role="status">Loading…</p>}

        {(phase === 'signedOut' || phase === 'signingIn') && (
          <section className="app-block">
            <h1 className="app-title">Figma to Klaviyo templates</h1>
            <p className="app-note">Select an email frame, check the cuts SLICE finds, and send it to Klaviyo as a drag-and-drop template.</p>
            {phase === 'signedOut' ? (
              <button type="button" className="btn btn--primary btn--block" onClick={signIn}>Sign in to SLICE</button>
            ) : (
              <>
                <p className="app-wait" role="status"><span className="app-dot" />Finish signing in in your browser. This panel updates by itself.</p>
                <button type="button" className="btn btn--quiet btn--block" onClick={() => { run.current += 1; setPhase('signedOut'); }}>Cancel</button>
              </>
            )}
            <p className="app-fine">New to SLICE? Signing in creates a free account: 10 emails a month, no card.</p>
          </section>
        )}

        {phase === 'home' && (
          <section className="app-block">
            {frames.length === 1 && (
              <>
                <p className="app-label">Selected frame</p>
                <h1 className="app-title">{frames[0].name}</h1>
                <p className="app-note">{frames[0].width} × {frames[0].height} px</p>
              </>
            )}
            {frames.length > 1 && (
              <>
                <p className="app-label">Selected frames</p>
                <h1 className="app-title">{frames.length} emails</h1>
                <ul className="app-frames">
                  {frames.map(frame => <li key={frame.id}><span>{frame.name}</span><span>{frame.width} × {frame.height}</span></li>)}
                </ul>
              </>
            )}
            {frames.length > 0 ? (
              <>
                <button type="button" className="btn btn--primary btn--block" onClick={() => slice()} disabled={short}>
                  {frames.length === 1
                    ? (updates ? 'Update in SLICE' : 'Slice this frame')
                    : updates === frames.length ? `Update ${frames.length} frames` : `Slice ${frames.length} frames`}
                </button>
                <p className="app-fine">
                  {short
                    ? `You have ${account.left} ${account.left === 1 ? 'email' : 'emails'} left this month. ${frames.length > 1 && account.left > 0 ? 'Select fewer frames, or upgrade' : 'Upgrade'} your plan in SLICE.`
                    : updates === 0
                      ? `Uses ${frames.length === 1 ? '1 email' : `${frames.length} emails`} from your plan. You’ll see the cuts before anything is sent.`
                      : `${frames.length === 1 ? 'You sliced this frame before, so this updates its project for free and keeps your cuts.' : `${updates} of these ${updates === 1 ? 'was' : 'were'} sliced before and ${updates === 1 ? 'is' : 'are'} updated for free, keeping the cuts.`}${fresh ? ` Uses ${fresh === 1 ? '1 email' : `${fresh} emails`} for the rest.` : ''} You’ll see the cuts before anything is sent.`}
                </p>
                {updates > 0 && (
                  <button type="button" className="btn btn--quiet btn--block" onClick={() => slice(true)} disabled={shortAsNew}>
                    {frames.length === 1 ? 'Slice as a new email' : 'Slice all as new emails'}
                  </button>
                )}
              </>
            ) : (
              <>
                <h1 className="app-title">Select an email frame</h1>
                <p className="app-note">{selection.count > 0 ? 'That selection isn’t a frame. Click the frame that holds the whole email.' : 'Click the frame that holds the whole email in Figma. Shift-click to add more and send a whole campaign.'}</p>
              </>
            )}
          </section>
        )}

        {phase === 'slicing' && (
          <section className="app-block">
            <h1 className="app-title">Slicing</h1>
            <p className="app-wait" role="status"><span className="app-dot" />{step}…</p>
            <button type="button" className="btn btn--quiet btn--block" onClick={startOver}>Cancel</button>
          </section>
        )}

        {(phase === 'preview' || phase === 'sending') && project && (
          <>
            <section className="app-block app-block--tight">
              {many && (
                <div className="app-pager" role="group" aria-label="Sliced frames">
                  <button type="button" className="btn btn--quiet btn--sm" onClick={() => setAt(i => Math.max(0, i - 1))} disabled={at === 0} aria-label="Previous frame">‹</button>
                  <span><strong>{project.name.replace(/\.png$/, '')}</strong> · {at + 1} of {projects.length}</span>
                  <button type="button" className="btn btn--quiet btn--sm" onClick={() => setAt(i => Math.min(projects.length - 1, i + 1))} disabled={at === projects.length - 1} aria-label="Next frame">›</button>
                </div>
              )}
              <p className="app-label">
                {project.updated
                  ? `Updated · ${project.changed.length === 0 ? 'no sections changed' : `${project.changed.length} of ${project.meta.length} ${project.meta.length === 1 ? 'section' : 'sections'} changed`}`
                  : `${project.meta.length} sections found`} · {includedOf(project)} included
              </p>
              <div className="pv-scroll" tabIndex={0} role="group" aria-label="Preview of the cuts"><Preview key={project.taskId} project={project} onToggle={toggle} /></div>
              <p className="app-fine">Click a section to leave it out. To move a cut, open it in SLICE.</p>
            </section>

            <section className="app-block app-send">
              {usable.length > 0 ? (
                <>
                  <label className="app-field">
                    Brand
                    <select className="brand-field" value={brand ? brand.id : ''} onChange={event => { setBrandId(event.target.value); }}>
                      {usable.map(b => <option key={b.id} value={b.id}>{b.name} · {platformOf(b).label}</option>)}
                    </select>
                  </label>
                  {!images && (
                    <>
                  <label className="app-field">
                    Link for every section
                    <input className="brand-field" type="text" inputMode="url" value={link} placeholder={brand?.default_link || 'https://brand.com'} onChange={event => setLink(event.target.value)} />
                  </label>
                  <p className="app-fine">{link.trim() ? `Link used for ${many ? 'these sends' : 'this send'} only.` : brand?.default_link ? 'Empty uses the brand’s default link.' : 'Empty leaves sections without a link.'}</p>
                    </>
                  )}
                  {images && <p className="app-fine">{platform.summary}, named in order.</p>}
                  <button type="button" className="btn btn--primary btn--block" onClick={send} disabled={phase === 'sending' || sendable.length === 0}>
                    {phase === 'sending' ? `${step}…` : sendable.length > 1 ? `${images ? 'Send images' : 'Create templates'} for ${sendable.length} emails` : images ? platform.action : 'Send to Klaviyo'}
                  </button>
                </>
              ) : (
                <>
                  <h2 className="app-sub">Add a brand to send</h2>
                  {brands.canManage ? (
                    <>
                      <p className="app-fine">Sign in to Klaviyo in your browser and press Allow. This panel updates by itself. Braze and Mailchimp brands are added with a key on the Brands page in SLICE.</p>
                      <button type="button" className="btn btn--primary btn--block" onClick={connectBrand}>Connect Klaviyo</button>
                    </>
                  ) : (
                    <p className="app-fine">Ask a workspace owner or admin to add a brand in SLICE, then come back.</p>
                  )}
                </>
              )}
              <button type="button" className="btn btn--quiet btn--block" onClick={() => openInSlice(project)} disabled={phase === 'sending'}>Open in SLICE</button>
              <p className="app-fine">Opens {many ? 'the frame shown' : 'this project'} in the SLICE editor to adjust cuts or download a ZIP. No extra email is used.</p>
            </section>
          </>
        )}

        {phase === 'sent' && results.length > 0 && (
          <section className="app-block">
            <p className="app-label app-ok">{sentOk.length === results.length ? (results.length > 1 ? `${results.length} emails sent` : sendsImages(results[0].brand) ? 'Images added' : 'Template ready') : `${sentOk.length} of ${results.length} sent`}</p>
            {results.length === 1 && sentOk.length === 1 && sendsImages(results[0].brand) ? (
              <>
                <h1 className="app-title">{results[0].project.name.replace(/\.png$/, '')}</h1>
                <p className="app-note">Added {results[0].images} images to {results[0].brandName}’s {platformOf(results[0].brand).label} {platformOf(results[0].brand).library}{results[0].folder ? ` in “${results[0].folder}”` : ''}. They’re named in order, so you can drop them in top to bottom.</p>
                <button type="button" className="btn btn--quiet btn--block" onClick={() => openInSlice(results[0].project)}>Open in SLICE</button>
              </>
            ) : results.length === 1 && sentOk.length === 1 ? (
              <>
                <h1 className="app-title">{results[0].name}</h1>
                <p className="app-note">Created in {results[0].brandName}’s Klaviyo account with {results[0].images} images{results[0].uploaded != null && results[0].uploaded < results[0].images ? `, ${results[0].images - results[0].uploaded} reused from its library` : ''}.</p>
                <button type="button" className="btn btn--primary btn--block" onClick={() => openExternal(results[0].url)}>Open in Klaviyo</button>
                <button type="button" className="btn btn--quiet btn--block" onClick={() => openInSlice(results[0].project)}>Open in SLICE</button>
              </>
            ) : (
              <>
                <h1 className="app-title">{results[0].brandName}</h1>
                <ul className="app-results">
                  {results.map(r => (
                    <li key={r.project.taskId}>
                      <span className="app-results-name">{r.name}</span>
                      {r.failed
                        ? <span className="app-results-fail">{r.failed}</span>
                        : r.url
                          ? <button type="button" className="app-link" onClick={() => openExternal(r.url)}>Open in Klaviyo</button>
                          : <span className="app-results-ok">{r.images} images added</span>}
                    </li>
                  ))}
                </ul>
              </>
            )}
            <button type="button" className="btn btn--quiet btn--block" onClick={startOver}>Slice more frames</button>
          </section>
        )}
      </main>

      {account && (
        <footer className="app-foot">
          <span>{account.email}</span>
          {project && phase === 'preview' && <button type="button" className="app-link" onClick={startOver}>Start over</button>}
          <button type="button" className="app-link" onClick={signOut}>Sign out</button>
        </footer>
      )}
    </div>
  );
}
