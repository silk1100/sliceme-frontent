// SLICE Figma plugin panel: sign in, slice the selected frame, preview the
// cuts, then send to Klaviyo or open the project in SLICE. The cuts come from
// the same code the web editor uses (src/features/slicer), so the preview,
// the editor and Klaviyo always agree.
import { useCallback, useEffect, useRef, useState } from 'react';
import { classOf } from '../../../src/features/slicer/classes';
import { proposeSlices, toSavePayload } from '../../../src/features/slicer/geometry';
import { buildKlaviyoSend } from '../../../src/features/slicer/klaviyoExport';
import { fitForUpload } from '../../../src/lib/uploadImage';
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
          aria-label={`${sliceLabel(m)}: ${m.excluded ? 'left out' : 'included'}`}
          onClick={() => onToggle(i)}
        >
          {i > 0 && <span className="pv-cut" />}
          {(m.xCuts || []).map(x => <span key={x} className="pv-col" style={{ left: `${(x / width) * 100}%` }} />)}
          <span className="pv-tag">{sliceLabel(m)}{m.excluded ? ' · left out' : ''}</span>
        </button>
      ))}
    </div>
  );
}

export default function App() {
  const [phase, setPhase] = useState('boot'); // boot | signedOut | signingIn | home | slicing | preview | sending | sent
  const [selection, setSelection] = useState({ count: 0, frame: null });
  const [account, setAccount] = useState(null); // { email, left, total }
  const [brands, setBrands] = useState({ list: [], canManage: false });
  const [brandId, setBrandId] = useState('');
  const [link, setLink] = useState('');
  const [project, setProject] = useState(null);
  const [step, setStep] = useState('');
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const run = useRef(0); // cancels polling loops when the person moves on

  const usable = brands.list.filter(brand => brand.status === 'connected');
  const brand = usable.find(b => String(b.id) === String(brandId)) || usable[0] || null;

  const signedOut = useCallback(() => {
    run.current += 1;
    api.setToken(null);
    post({ type: 'set-token', token: null });
    setAccount(null);
    setProject(null);
    setPhase('signedOut');
  }, []);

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

  const loadAccount = useCallback(async () => {
    const [me] = await Promise.all([api.getMe(), loadBrands()]);
    setAccount({ email: me.email, total: me.monthly_quota_total, left: Math.max(0, me.monthly_quota_total - me.monthly_quota_used) });
  }, [loadBrands]);

  // Boot: the document side sends the saved key and the current selection.
  useEffect(() => {
    const off = onMessage(async message => {
      if (message.type === 'selection') setSelection({ count: message.count, frame: message.frame });
      if (message.type === 'boot') {
        setSelection({ count: message.count, frame: message.frame });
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

  const slice = async () => {
    const frame = selection.frame;
    if (!frame) return;
    setError('');
    setResult(null);
    const mine = ++run.current;
    setPhase('slicing');
    try {
      setStep('Exporting the frame');
      const exported = await ask({ type: 'export', id: frame.id });
      const name = `${exported.name || 'Figma frame'}.png`;
      const fitted = await fitForUpload(new Blob([exported.bytes], { type: 'image/png' }), name, 'image/png');
      setStep('Finding the sections');
      const { task_id: taskId } = await api.submitDesign(fitted.file);
      let detections = null;
      while (run.current === mine) {
        await wait(POLL_MS);
        const task = await api.getTask(taskId);
        if (task.status === 'SUCCESS' && task.result) { detections = task.result.detections; break; }
        if (task.status === 'FAILURE') throw new Error(task.error || 'Slicing failed. Your email wasn’t used. Try again.');
      }
      if (run.current !== mine) return;
      setStep('Placing the cuts');
      const { canvas, url } = await loadCanvas(fitted.file);
      const proposal = proposeSlices(canvas, detections, SLICING);
      const next = { taskId, name, canvas, url, width: canvas.width, height: canvas.height, cuts: proposal.cuts, meta: proposal.meta };
      await api.saveSlices(taskId, toSavePayload(next.cuts, next.meta, next.width, next.height)).catch(() => null);
      setProject(next);
      setPhase('preview');
      api.getMe().then(me => setAccount(a => a && { ...a, left: Math.max(0, me.monthly_quota_total - me.monthly_quota_used) })).catch(() => null);
    } catch (err) {
      if (run.current !== mine) return;
      if (err?.status === 402) fail(new Error('You’ve used all your emails for this month. Upgrade your plan in SLICE to slice more.'), 'home');
      else fail(err, 'home');
    }
  };

  const toggle = index => setProject(p => ({ ...p, meta: p.meta.map((m, i) => (i === index ? { ...m, excluded: !m.excluded } : m)) }));

  const save = () => api.saveSlices(project.taskId, toSavePayload(project.cuts, project.meta, project.width, project.height));

  const openInSlice = async () => {
    setError('');
    try {
      await save();
      openExternal(`${api.SITE_URL}/editor/${encodeURIComponent(project.taskId)}`);
    } catch (err) { fail(err); }
  };

  const send = async () => {
    if (!brand) return;
    setError('');
    setPhase('sending');
    try {
      const href = link.trim();
      const meta = href ? project.meta.map(m => ({ ...m, href })) : project.meta;
      await save().catch(() => null);
      const { form } = await buildKlaviyoSend({ source: project.canvas, width: project.width, height: project.height, cuts: project.cuts, meta, filename: project.name, format: 'auto' });
      setResult({ ...(await api.sendToKlaviyo(brand.id, form)), brandName: brand.name });
      setPhase('sent');
    } catch (err) { fail(err, 'preview'); }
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
    if (project?.url) URL.revokeObjectURL(project.url);
    setProject(null);
    setResult(null);
    setError('');
    setPhase('home');
  };

  const included = project ? project.meta.filter(m => !m.excluded).length : 0;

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
            {selection.frame ? (
              <>
                <p className="app-label">Selected frame</p>
                <h1 className="app-title">{selection.frame.name}</h1>
                <p className="app-note">{selection.frame.width} × {selection.frame.height} px</p>
                <button type="button" className="btn btn--primary btn--block" onClick={slice} disabled={account?.left === 0}>Slice this frame</button>
                <p className="app-fine">{account?.left === 0 ? 'You’ve used all your emails for this month. Upgrade your plan in SLICE.' : 'Uses 1 email from your plan. You’ll see the cuts before anything is sent.'}</p>
              </>
            ) : (
              <>
                <h1 className="app-title">Select an email frame</h1>
                <p className="app-note">{selection.count > 1 ? 'Select one frame at a time.' : 'Click the frame that holds the whole email in Figma. It appears here.'}</p>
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
              <p className="app-label">{project.meta.length} sections found · {included} included</p>
              <div className="pv-scroll" tabIndex={0} role="group" aria-label="Preview of the cuts"><Preview project={project} onToggle={toggle} /></div>
              <p className="app-fine">Click a section to leave it out. To move a cut, open it in SLICE.</p>
            </section>

            <section className="app-block app-send">
              {usable.length > 0 ? (
                <>
                  <label className="app-field">
                    Brand
                    <select className="brand-field" value={brand ? brand.id : ''} onChange={event => { setBrandId(event.target.value); }}>
                      {usable.map(b => <option key={b.id} value={b.id}>{b.name} · Klaviyo</option>)}
                    </select>
                  </label>
                  <label className="app-field">
                    Link for every section
                    <input className="brand-field" type="text" inputMode="url" value={link} placeholder={brand?.default_link || 'https://brand.com'} onChange={event => setLink(event.target.value)} />
                  </label>
                  <p className="app-fine">{link.trim() ? 'Used for this send only.' : brand?.default_link ? 'Empty uses the brand’s default link.' : 'Empty leaves sections without a link.'}</p>
                  <button type="button" className="btn btn--primary btn--block" onClick={send} disabled={phase === 'sending' || included === 0}>
                    {phase === 'sending' ? 'Sending…' : 'Send to Klaviyo'}
                  </button>
                </>
              ) : (
                <>
                  <h2 className="app-sub">Connect a brand to send</h2>
                  {brands.canManage ? (
                    <>
                      <p className="app-fine">Sign in to Klaviyo in your browser and press Allow. This panel updates by itself.</p>
                      <button type="button" className="btn btn--primary btn--block" onClick={connectBrand}>Connect Klaviyo</button>
                    </>
                  ) : (
                    <p className="app-fine">Ask a workspace owner or admin to connect a Klaviyo account in SLICE, then come back.</p>
                  )}
                </>
              )}
              <button type="button" className="btn btn--quiet btn--block" onClick={openInSlice} disabled={phase === 'sending'}>Open in SLICE</button>
              <p className="app-fine">Opens this project in the SLICE editor to adjust cuts or download a ZIP. No extra email is used.</p>
            </section>
          </>
        )}

        {phase === 'sent' && result && (
          <section className="app-block">
            <p className="app-label app-ok">Template ready</p>
            <h1 className="app-title">{result.name}</h1>
            <p className="app-note">Created in {result.brandName}’s Klaviyo account with {result.images} images{result.uploaded != null && result.uploaded < result.images ? `, ${result.images - result.uploaded} reused from its library` : ''}.</p>
            <button type="button" className="btn btn--primary btn--block" onClick={() => openExternal(result.url)}>Open in Klaviyo</button>
            <button type="button" className="btn btn--quiet btn--block" onClick={openInSlice}>Open in SLICE</button>
            <button type="button" className="btn btn--quiet btn--block" onClick={startOver}>Slice another frame</button>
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
