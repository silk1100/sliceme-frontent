// Slice editor (/editor/:taskId).
//
// The model's detections (from the backend) are turned into gapless slices by
// the projector in features/slicer/geometry.js; the user adjusts cuts, slice
// types and columns, then saves explicitly. Saved slices live in the
// prediction's results.slices on the backend; raw detections stay untouched.
//
// The image itself still comes from the browser cache (navigation state or
// IndexedDB) — see "Known limitation" in AI_logs/TODO.md. When this browser
// doesn't have it (another device, or after signing out), the user picks the
// original file and it is checked against the project's stored size.
//
// The previous bounding-box editor is kept, unrouted, in src/legacy/BoxEditor.jsx.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import JSZip from 'jszip';
import Sidebar from '../components/Sidebar';
import { useAuth } from '../hooks/useAuth';
import { getPredictionByTaskId, saveSlices } from '../lib/api';
import { getItem as sessionGet, setItem as sessionSet } from '../lib/sessionStore';
import SliceCanvas from '../features/slicer/SliceCanvas';
import { CLASSES, MAX_COLUMNS, OUTLOOK_LIMIT, classOf } from '../features/slicer/classes';
import {
  defaultMeta,
  detectCuts,
  proposeSlices,
  sliceRects,
  slicesFromSaved,
  toSavePayload
} from '../features/slicer/geometry';
import './Editor.css';

const DEFAULT_TOL = 12;
const DEFAULT_MIN_RUN = 26;

function snapshotOf(cuts, meta) {
  return JSON.stringify({ cuts, meta: meta.map(m => ({ cls: m.cls, xCuts: m.xCuts })) });
}

function readFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = e => resolve(e.target.result);
    reader.onerror = () => reject(new Error('Could not read the file'));
    reader.readAsDataURL(file);
  });
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not load the image'));
    el.src = src;
  });
}

export default function Editor() {
  const { taskId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const userId = user?.id;

  const [project, setProject] = useState(null); // { filename, imageDataUrl, result }
  const [image, setImage] = useState(null); // { src, width, height }
  const [sourceCanvas, setSourceCanvas] = useState(null); // full-size pixels for detection, loupe and export
  const [cuts, setCuts] = useState([]);
  const [meta, setMeta] = useState([]);
  const [savedSnapshot, setSavedSnapshot] = useState(null);
  const [proposalSource, setProposalSource] = useState(null); // 'saved' | 'model' | 'pixels'
  const [undetected, setUndetected] = useState(0); // proposed slices the model did not detect

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [missingImage, setMissingImage] = useState(false);
  const [attachError, setAttachError] = useState(null);
  const [attaching, setAttaching] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const attachInputRef = useRef(null);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState(null); // { kind: 'ok'|'error', text }
  const [downloading, setDownloading] = useState(false);

  const [showAdvanced, setShowAdvanced] = useState(false);
  const [tol, setTol] = useState(DEFAULT_TOL);
  const [minRun, setMinRun] = useState(DEFAULT_MIN_RUN);

  const dirty = savedSnapshot !== null && snapshotOf(cuts, meta) !== savedSnapshot;

  // ---- load project: image from cache, latest results from the backend ----
  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      setError(null);
      setMissingImage(false);
      try {
        let cached = location.state?.imageDataUrl ? location.state : null;
        if (!cached && userId) cached = await sessionGet(userId, taskId);
        if (!cached?.imageDataUrl) {
          if (active) setMissingImage(true);
          return;
        }

        // Backend is the source of truth for results (including saved slices).
        let result = cached.result || {};
        try {
          const prediction = await getPredictionByTaskId(taskId);
          if (prediction?.results) result = { ...result, ...prediction.results };
        } catch (fetchError) {
          console.warn('Could not refresh prediction from the backend; using cached result.', fetchError);
        }

        const el = await loadImage(cached.imageDataUrl);
        const canvas = document.createElement('canvas');
        canvas.width = el.naturalWidth;
        canvas.height = el.naturalHeight;
        canvas.getContext('2d').drawImage(el, 0, 0);
        if (!active) return;

        setSourceCanvas(canvas);
        const W = canvas.width;
        const H = canvas.height;

        const saved = slicesFromSaved(result.slices, W, H);
        let next;
        if (saved) {
          next = { ...saved, source: 'saved' };
        } else {
          next = proposeSlices(canvas, result.detections, { tol: DEFAULT_TOL, minRun: DEFAULT_MIN_RUN });
        }

        setProject({ ...cached, result });
        setImage({ src: cached.imageDataUrl, width: W, height: H });
        setCuts(next.cuts);
        setMeta(next.meta);
        setProposalSource(next.source);
        setUndetected(next.filled ?? 0);
        // A fresh proposal counts as unsaved so the user can persist it.
        setSavedSnapshot(saved ? snapshotOf(next.cuts, next.meta) : '');
      } catch (loadError) {
        if (active) setError(loadError.message || 'Failed to open this project.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [taskId, userId, location.state, reloadKey]);

  // Warn before leaving with unsaved edits.
  useEffect(() => {
    if (!dirty) return undefined;
    const onBeforeUnload = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty]);

  const confirmLeave = () => !dirty || window.confirm('You have unsaved changes. Leave without saving?');

  // ---- open with the original file (image not cached in this browser) ----
  const handleAttach = async file => {
    if (!file || !userId) return;
    setAttachError(null);
    setAttaching(true);
    try {
      const imageDataUrl = await readFile(file);
      const el = await loadImage(imageDataUrl);
      let prediction = null;
      try {
        prediction = await getPredictionByTaskId(taskId);
      } catch (fetchError) {
        console.warn('Could not load the project to check the image size.', fetchError);
      }
      const w = prediction?.image_width;
      const h = prediction?.image_height;
      if (w && h && (el.naturalWidth !== w || el.naturalHeight !== h)) {
        setAttachError(`That image is ${el.naturalWidth}×${el.naturalHeight}px, but this project was made from a ${w}×${h}px image. Please choose the original file.`);
        return;
      }
      await sessionSet(userId, taskId, {
        taskId,
        imageDataUrl,
        filename: prediction?.original_filename || file.name,
        result: prediction?.results || {},
        createdAt: prediction?.created_at || new Date().toISOString()
      });
      setReloadKey(k => k + 1);
    } catch (attachFailure) {
      setAttachError(attachFailure.message || 'Could not use that file.');
    } finally {
      setAttaching(false);
    }
  };

  const editCuts = useCallback((next) => { setCuts(next); setSaveMessage(null); }, []);
  const editMeta = useCallback((next) => { setMeta(next); setSaveMessage(null); }, []);

  const setClassOf = (i, clsId) => editMeta(meta.map((m, k) => (k === i ? { ...m, cls: clsId } : m)));

  // Each click adds an evenly spaced column (max MAX_COLUMNS), then back to one.
  const cycleColumns = (i) => {
    if (!image) return;
    editMeta(meta.map((m, k) => {
      if (k !== i) return m;
      const n = ((m.xCuts.length + 1) % MAX_COLUMNS) + 1;
      const xCuts = [];
      for (let c = 1; c < n; c++) xCuts.push(Math.round((image.width * c) / n));
      return { ...m, xCuts };
    }));
  };

  // ---- advanced: local re-proposals (free, no model call) ----
  const resetToModel = () => {
    if (!sourceCanvas) return;
    if (dirty && !window.confirm('Replace your current slices with the model proposal?')) return;
    const next = proposeSlices(sourceCanvas, project?.result?.detections, { tol, minRun });
    editCuts(next.cuts);
    editMeta(next.meta);
    setProposalSource(next.source);
    setUndetected(next.filled);
  };

  const detectFromGaps = () => {
    if (!sourceCanvas) return;
    if (dirty && !window.confirm('Replace your current slices with gap detection?')) return;
    const found = detectCuts(sourceCanvas, tol, minRun);
    editCuts(found);
    editMeta(defaultMeta(found.length));
    setProposalSource('pixels');
  };

  // ---- save ----
  const handleSave = async () => {
    if (!image) return;
    setSaving(true);
    setSaveMessage(null);
    try {
      const payload = toSavePayload(cuts, meta, image.width, image.height);
      const response = await saveSlices(taskId, payload);
      const slices = response?.slices || payload;
      setSavedSnapshot(snapshotOf(cuts, meta));
      setProposalSource('saved');
      setSaveMessage({ kind: 'ok', text: 'Saved' });
      if (userId && project) {
        const updated = { ...project, result: { ...(project.result || {}), slices } };
        setProject(updated);
        sessionSet(userId, taskId, {
          taskId,
          imageDataUrl: updated.imageDataUrl,
          filename: updated.filename,
          result: updated.result,
          createdAt: updated.createdAt || new Date().toISOString()
        }).catch(cacheError => console.warn('Saved to backend, but local cache update failed.', cacheError));
      }
    } catch (saveError) {
      console.error('Failed to save slices:', saveError);
      setSaveMessage({ kind: 'error', text: saveError.message || 'Failed to save. Please try again.' });
    } finally {
      setSaving(false);
    }
  };

  // ---- download ZIP: one PNG per slice/column + manifest.json ----
  const rects = useMemo(
    () => (image ? sliceRects(cuts, meta, image.width, image.height) : []),
    [cuts, meta, image]
  );

  const handleDownloadZip = async () => {
    const source = sourceCanvas;
    if (!source || !image) return;
    setDownloading(true);
    try {
      const zip = new JSZip();
      const base = (project?.filename || 'design').replace(/\.[^/.]+$/, '').replace(/\s+/g, '_');
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      const manifestSlices = [];

      for (const r of rects) {
        const className = classOf(r.cls).name;
        const index = String(r.sliceIndex + 1).padStart(2, '0');
        const column = r.columns > 1 ? `_col${r.column + 1}` : '';
        const file = `${base}_${index}_${className}${column}.png`;
        canvas.width = r.x1 - r.x0;
        canvas.height = r.y1 - r.y0;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(source, r.x0, r.y0, canvas.width, canvas.height, 0, 0, canvas.width, canvas.height);
        const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
        zip.file(file, blob);

        let entry = manifestSlices[r.sliceIndex];
        if (!entry) {
          entry = { index: r.sliceIndex + 1, class_name: className, y0: r.y0, y1: r.y1, columns: [] };
          manifestSlices[r.sliceIndex] = entry;
        }
        entry.columns.push({ x0: r.x0, x1: r.x1, file });
      }

      zip.file('manifest.json', JSON.stringify({
        filename: project?.filename,
        width: image.width,
        height: image.height,
        slices: manifestSlices
      }, null, 2));

      const content = await zip.generateAsync({ type: 'blob' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(content);
      link.download = `${base}_sliced.zip`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 2000);
    } catch (zipError) {
      console.error('Download error:', zipError);
      setSaveMessage({ kind: 'error', text: 'Failed to create the ZIP file.' });
    } finally {
      setDownloading(false);
    }
  };

  // ---- render ----
  if (loading || error || missingImage) {
    return (
      <div className="editor-page">
        <Sidebar />
        <main className="editor-main editor-main--message">
          {loading ? (
            <div className="loading">Loading...</div>
          ) : missingImage ? (
            <div className="editor-error editor-attach">
              <h2>Choose the original image</h2>
              <p>
                This project's slices are saved in your account, but the design image is only kept in the
                browser it was uploaded from. Pick the same file to keep editing. It won't use a credit.
              </p>
              {attachError && <div className="error-message" role="alert">{attachError}</div>}
              <div className="editor-attach-actions">
                <button
                  className="editor-btn editor-btn--primary"
                  onClick={() => attachInputRef.current?.click()}
                  disabled={attaching}
                >
                  {attaching ? 'Opening...' : 'Choose file'}
                </button>
                <button className="editor-btn editor-btn--secondary" onClick={() => navigate('/projects')}>Back to projects</button>
              </div>
              <input
                ref={attachInputRef}
                type="file"
                accept="image/*"
                hidden
                onChange={e => { handleAttach(e.target.files?.[0]); e.target.value = ''; }}
              />
            </div>
          ) : (
            <div className="editor-error">
              <div className="error-message">{error}</div>
              <button className="editor-btn" onClick={() => navigate('/projects')}>Back to projects</button>
            </div>
          )}
        </main>
      </div>
    );
  }

  const boundaries = [0, ...cuts, image.height];
  const sourceLabel = {
    saved: 'Your saved slices',
    model: "Model's proposal (not saved yet)",
    pixels: 'Detected from gaps (not saved yet)'
  }[proposalSource];

  return (
    <div className="editor-page">
      <Sidebar confirmLeave={confirmLeave} />

      <main className="editor-main">
        <SliceCanvas
          image={image}
          sourceCanvas={sourceCanvas}
          cuts={cuts}
          meta={meta}
          onCutsChange={editCuts}
          onMetaChange={editMeta}
        />

        <aside className="editor-sidebar">
          <div className="sidebar-header">
            <h3>Slices</h3>
            <span className="detection-count">{rects.length} pieces</span>
          </div>
          <div className="slicer-source">
            {project?.filename} · {image.width}×{image.height}px
            {sourceLabel && <div className="slicer-source-state">{sourceLabel}</div>}
            {proposalSource === 'model' && undetected > 0 && (
              <div className="slicer-source-state">
                {undetected === 1 ? '1 area was' : `${undetected} areas were`} not recognised and set to Body. Please check the slice types.
              </div>
            )}
          </div>

          <div className="slice-list">
            {boundaries.slice(0, -1).map((y0, i) => {
              const y1 = boundaries[i + 1];
              const m = meta[i] || { cls: 1, xCuts: [] };
              const cls = classOf(m.cls);
              const columns = m.xCuts.length + 1;
              return (
                <div key={i} className="slice-item" style={{ borderLeftColor: cls.color }}>
                  <select
                    value={m.cls}
                    onChange={(e) => setClassOf(i, Number(e.target.value))}
                    className="slice-item-class"
                    aria-label={`Slice ${i + 1} type`}
                  >
                    {CLASSES.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                  <button
                    type="button"
                    className={`slice-item-cols ${columns > 1 ? 'active' : ''}`}
                    onClick={() => cycleColumns(i)}
                    title={`Split into columns (click to cycle 1–${MAX_COLUMNS}); drag dividers on the image`}
                  >
                    ⫼ {columns}
                  </button>
                  <span className="slice-item-size">
                    {y1 - y0}px{y1 - y0 > OUTLOOK_LIMIT ? ' ⚠' : ''}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="advanced">
            <button
              type="button"
              className="advanced-toggle"
              onClick={() => setShowAdvanced(v => !v)}
              aria-expanded={showAdvanced}
            >
              {showAdvanced ? '▾' : '▸'} Advanced
            </button>
            {showAdvanced && (
              <div className="advanced-body">
                <label className="advanced-label" htmlFor="slicer-min-run">Min gap height: {minRun}px</label>
                <input id="slicer-min-run" type="range" min="8" max="80" value={minRun} onChange={(e) => setMinRun(Number(e.target.value))} />
                <p className="advanced-help">Cutting through text? Raise this past the line spacing (~40–50).</p>
                <label className="advanced-label" htmlFor="slicer-tol">Flatness tolerance: {tol}</label>
                <input id="slicer-tol" type="range" min="4" max="40" value={tol} onChange={(e) => setTol(Number(e.target.value))} />
                <div className="advanced-actions">
                  <button type="button" className="editor-btn editor-btn--secondary" onClick={detectFromGaps}>Detect from gaps</button>
                  <button type="button" className="editor-btn editor-btn--secondary" onClick={resetToModel}>Reset to model</button>
                </div>
                <p className="advanced-help">Both replace your current slices. Neither uses a credit.</p>
              </div>
            )}
          </div>

          <div className="sidebar-actions">
            {saveMessage && (
              <div className={saveMessage.kind === 'error' ? 'save-error' : 'save-ok'}>{saveMessage.text}</div>
            )}
            <button
              type="button"
              className="editor-btn editor-btn--primary"
              onClick={handleSave}
              disabled={saving || !dirty}
            >
              {saving ? 'Saving...' : dirty ? 'Save' : 'Saved'}
            </button>
            <button
              type="button"
              className="download-btn"
              onClick={handleDownloadZip}
              disabled={downloading || rects.length === 0}
            >
              {downloading ? 'Creating ZIP...' : 'Download ZIP'}
            </button>
          </div>
        </aside>
      </main>
    </div>
  );
}
