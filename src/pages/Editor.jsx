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
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import CheckIcon from '../components/CheckIcon';
import ExportSettings from '../components/ExportSettings';
import Sidebar from '../components/Sidebar';
import SendToKlaviyo from '../components/SendToKlaviyo';
import { useAuth } from '../hooks/useAuth';
import { ApiError, fetchDesignImage, getPredictionByTaskId, saveSlices, undoDesignUpdate, updateDesign } from '../lib/api';
import { fitForUpload } from '../lib/uploadImage';
import { carryDetections, carrySlices } from '../features/slicer/designUpdate';
import { getItem as sessionGet, setItem as sessionSet } from '../lib/sessionStore';
import SliceCanvas from '../features/slicer/SliceCanvas';
import { CLASSES, FOOTER_ID, MAX_COLUMNS, OUTLOOK_LIMIT, classOf, onlyLastFooter } from '../features/slicer/classes';
import {
  evenColumnCuts,
  proposeSlices,
  sliceRects,
  slicesFromSaved,
  toSavePayload
} from '../features/slicer/geometry';
import {
  autoFormats, downloadSlicesZip, estimateSizes, EXPORT_FORMATS, formatBytes, formatOfSlice, HEAVY_SLICE_BYTES
} from '../features/slicer/exportZip';
import { trackEvent } from '../lib/analytics';
import './Editor.css';

// Fixed slicing settings (tuned by hand; not user-adjustable):
// TOL: how much a pixel row may vary and still count as "flat" background.
// MIN_RUN: how tall a flat gap must be (px) before it can hold a cut.
const SLICING = { tol: 20, minRun: 23 };
const AUTOSAVE_DELAY_MS = 800;

// The export format is remembered per browser (a light convenience;
// storage can be unavailable, so every read and write is guarded).
const EXPORT_KEY = 'slice:export-settings';
const DEFAULT_EXPORT = { format: 'auto' }; // Auto: JPG for photos, PNG for the rest
function readExportSettings() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(EXPORT_KEY) || 'null');
    // Older saves also hold a size (1x/2x), which is no longer used.
    if (saved && EXPORT_FORMATS.includes(saved.format)) return { format: saved.format };
  } catch { /* storage unavailable */ }
  return DEFAULT_EXPORT;
}

function snapshotOf(cuts, meta) {
  return JSON.stringify({ cuts, meta: meta.map(m => ({ cls: m.cls, xCuts: m.xCuts, excluded: !!m.excluded, format: m.format || null })) });
}

// Which slices are left out of the download, and any per-slice file format,
// are saved with the project. Until the backend keeps those fields, a copy is
// kept in this browser too and used when the saved slices come back without them.
const excludedKey = taskId => `slice:excluded:${taskId}`;
function rememberExcluded(taskId, meta) {
  try {
    const excluded = meta.flatMap((m, i) => (m.excluded ? [i] : []));
    const formats = Object.fromEntries(meta.flatMap((m, i) => (m.format ? [[i, m.format]] : [])));
    window.localStorage.setItem(excludedKey(taskId), JSON.stringify({ count: meta.length, excluded, formats }));
  } catch { /* storage unavailable */ }
}
function withRememberedExcluded(taskId, savedSections, meta) {
  const serverHas = key => savedSections?.some(s => key in s); // the backend keeps it
  try {
    const local = JSON.parse(window.localStorage.getItem(excludedKey(taskId)) || 'null');
    if (!local || local.count !== meta.length) return meta;
    return meta.map((m, i) => {
      let next = m;
      if (!serverHas('excluded') && Array.isArray(local.excluded) && local.excluded.includes(i)) next = { ...next, excluded: true };
      const f = local.formats?.[i];
      if (!serverHas('format') && (f === 'png' || f === 'jpg')) next = { ...next, format: f };
      return next;
    });
  } catch {
    return meta;
  }
}

// Which slices the last design update changed, kept per project in this browser
// so the marks survive a reload: { changed: [i], check: [i] }.
const UPDATE_MARKS_KEY = taskId => `slice.updateMarks.${taskId}`;
function readUpdateMarks(taskId) {
  try {
    const raw = JSON.parse(window.localStorage.getItem(UPDATE_MARKS_KEY(taskId)) || 'null');
    return raw && Array.isArray(raw.changed) ? { changed: raw.changed, check: raw.check || [], count: raw.count } : null;
  } catch { return null; }
}
function writeUpdateMarks(taskId, marks) {
  try {
    if (marks) window.localStorage.setItem(UPDATE_MARKS_KEY(taskId), JSON.stringify(marks));
    else window.localStorage.removeItem(UPDATE_MARKS_KEY(taskId));
  } catch { /* storage unavailable */ }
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

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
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
  const [edited, setEdited] = useState(false); // the user changed something since opening
  const savingRef = useRef(false);
  const latest = useRef({}); // newest values, for saves started from timers and page exits
  const saveNowRef = useRef(null);
  const [saveMessage, setSaveMessage] = useState(null); // { kind: 'ok'|'error', text }
  const [downloading, setDownloading] = useState(false);
  const [exportSettings, setExportSettings] = useState(readExportSettings);
  const changeExportSettings = next => {
    setExportSettings(next);
    try { window.localStorage.setItem(EXPORT_KEY, JSON.stringify(next)); } catch { /* storage unavailable */ }
  };
  const [downloaded, setDownloaded] = useState(false); // brief confirmed state on the button
  // Update design (a new version of the design behind the same slices)
  const [updateInfo, setUpdateInfo] = useState(null); // { left, canUndo } from the backend
  const [updateMarks, setUpdateMarks] = useState(() => readUpdateMarks(taskId));
  const [updating, setUpdating] = useState(false);
  const [updateError, setUpdateError] = useState(null); // { text, newProject }
  const updateInputRef = useRef(null);
  const downloadedTimer = useRef(null);
  useEffect(() => () => clearTimeout(downloadedTimer.current), []);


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
          // Not in this browser: use the copy stored for the workspace, if any.
          const blob = await fetchDesignImage(taskId).catch(() => null);
          if (blob) {
            const imageDataUrl = await blobToDataUrl(blob);
            cached = { imageDataUrl, filename: cached?.filename, result: cached?.result };
            if (userId) sessionSet(userId, taskId, { taskId, imageDataUrl, createdAt: new Date().toISOString() }).catch(() => {});
          }
        }
        if (!cached?.imageDataUrl) {
          if (active) setMissingImage(true);
          return;
        }

        // Backend is the source of truth for results (including saved slices).
        let result = cached.result || {};
        try {
          const prediction = await getPredictionByTaskId(taskId);
          if (prediction?.results) result = { ...result, ...prediction.results };
          if (prediction && active) {
            setUpdateInfo({ left: prediction.updates_left ?? 3, canUndo: !!prediction.can_undo_update, stored: !!prediction.has_image });
          }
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
          next = { ...saved, meta: withRememberedExcluded(taskId, result.slices?.sections, saved.meta), source: 'saved' };
        } else {
          next = proposeSlices(canvas, result.detections, SLICING);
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

  useEffect(() => {
    latest.current = { cuts, meta, image, project, dirty, edited };
  });

  // Closing the tab with a change not yet saved: start the save now and let
  // the browser ask, which gives it time to land.
  useEffect(() => {
    if (!dirty || !edited) return undefined;
    const onBeforeUnload = (e) => {
      saveNowRef.current?.({ keepalive: true });
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty, edited]);

  // ---- debug (add ?debug to the URL): copy the model's raw output + slices ----
  const debug = new URLSearchParams(location.search).has('debug');
  const [debugCopied, setDebugCopied] = useState(false);
  const [debugText, setDebugText] = useState(null);
  const copyDebugInfo = async () => {
    const text = JSON.stringify({
      task_id: taskId,
      filename: project?.filename,
      width: image?.width,
      height: image?.height,
      detections: project?.result?.detections ?? [],
      proposal_source: proposalSource,
      cuts,
      sections: meta.map(m => ({ cls: classOf(m.cls).name, x_cuts: m.xCuts }))
    });
    try {
      await navigator.clipboard.writeText(text);
      setDebugCopied(true);
      setTimeout(() => setDebugCopied(false), 2000);
    } catch {
      setDebugText(text); // clipboard blocked: show it to copy by hand
    }
  };

  // Leaving from the sidebar: save on the way out instead of asking.
  // Returns true, or a promise of true once the save is done (sign out waits).
  const confirmLeave = () => (
    latest.current.dirty && latest.current.edited
      ? saveNowRef.current({ keepalive: true }).then(() => true)
      : true
  );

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

  const editCuts = useCallback((next) => { setCuts(next); setSaveMessage(null); setEdited(true); }, []);
  const editMeta = useCallback((next) => { setMeta(onlyLastFooter(next)); setSaveMessage(null); setEdited(true); }, []);

  const toggleExcluded = (i) => editMeta(meta.map((m, k) => {
    if (k !== i) return m;
    const { excluded, ...rest } = m;
    return excluded ? rest : { ...rest, excluded: true };
  }));

  // The All tick box: everything included -> skip all; otherwise include all.
  const toggleAllExcluded = () => {
    const allIncluded = meta.every(m => !m.excluded);
    editMeta(meta.map(m => {
      const next = { ...m };
      if (allIncluded) next.excluded = true; else delete next.excluded;
      return next;
    }));
  };

  const setClassOf = (i, clsId) => editMeta(meta.map((m, k) => (k === i ? { ...m, cls: clsId } : m)));

  // Each click adds an evenly spaced column (max MAX_COLUMNS), then back to one.
  const cycleColumns = (i) => {
    if (!image) return;
    editMeta(meta.map((m, k) => {
      if (k !== i) return m;
      const n = ((m.xCuts.length + 1) % MAX_COLUMNS) + 1;
      return { ...m, xCuts: evenColumnCuts(n, image.width) };
    }));
  };

  // ---- start over from the model's suggestion (free, no model call) ----
  const resetToModel = () => {
    if (!sourceCanvas) return;
    if (!window.confirm('Replace your current slices with the suggested slices? Your edits will be lost.')) return;
    const next = proposeSlices(sourceCanvas, project?.result?.detections, SLICING);
    editCuts(next.cuts);
    editMeta(next.meta);
    setProposalSource(next.source);
    setUndetected(next.filled);
  };

  // ---- Update design: an edited version of the design, same slices ----
  // The cuts are found again in the new design (moving below an edit that
  // changed the height); the new image and moved slices are stored together.
  // Free (no model run), a few times per project; a mostly different design
  // is refused as a new email.
  const reopen = async (imageDataUrl, result) => {
    if (userId) {
      await sessionSet(userId, taskId, {
        taskId, imageDataUrl, filename: result.filename, result: result.result,
        createdAt: project?.createdAt || new Date().toISOString()
      }).catch(() => {});
    }
    // The page may have been opened with the old image in its navigation state.
    if (location.state) navigate(location.pathname, { replace: true, state: null });
    setReloadKey(k => k + 1);
  };

  const handleUpdateDesign = async (file) => {
    if (!file || !sourceCanvas || !image || updating) return;
    setUpdateError(null);
    setUpdating(true);
    try {
      if (latest.current.dirty) await saveNow({ manual: true });
      const imageDataUrl = await readFile(file);
      const el = await loadImage(imageDataUrl);
      const next = document.createElement('canvas');
      next.width = el.naturalWidth;
      next.height = el.naturalHeight;
      next.getContext('2d').drawImage(el, 0, 0);

      const carried = carrySlices(sourceCanvas, next, cuts, meta);
      const scale = next.width / sourceCanvas.width;
      const detections = carryDetections(project?.result?.detections, carried.shiftAt, scale);
      const { file: upload } = await fitForUpload(file, file.name, file.type);
      const form = new FormData();
      form.append('file', upload);
      form.append('slices', JSON.stringify(toSavePayload(carried.cuts, carried.meta, next.width, next.height)));
      form.append('detections', JSON.stringify(detections));
      form.append('filename', file.name);
      const response = await updateDesign(taskId, form);

      rememberExcluded(taskId, carried.meta);
      const marks = { changed: carried.changed, check: carried.check, count: carried.cuts.length + 1 };
      writeUpdateMarks(taskId, marks);
      setUpdateMarks(marks);
      setUpdateInfo(info => ({ ...info, left: response.updates_left, canUndo: true }));
      trackEvent('design_update');
      await reopen(imageDataUrl, {
        filename: file.name,
        result: { ...(project?.result || {}), slices: response.slices, detections }
      });
    } catch (failure) {
      const code = failure instanceof ApiError ? failure.code : null;
      setUpdateError({
        text: failure.message || "Couldn't update the design. Try again.",
        newProject: code === 'looks_new' || code === 'update_limit'
      });
    } finally {
      setUpdating(false);
    }
  };

  const handleUndoUpdate = async () => {
    if (updating) return;
    if (!window.confirm('Go back to the design and slices from before the update?')) return;
    setUpdateError(null);
    setUpdating(true);
    try {
      const response = await undoDesignUpdate(taskId);
      const blob = await fetchDesignImage(taskId);
      if (!blob) throw new Error("Couldn't load the earlier design.");
      writeUpdateMarks(taskId, null);
      setUpdateMarks(null);
      setUpdateInfo(info => ({ ...info, left: response.updates_left, canUndo: false }));
      await reopen(await blobToDataUrl(blob), {
        filename: project?.filename,
        result: { ...(project?.result || {}), slices: response.slices }
      });
    } catch (failure) {
      setUpdateError({ text: failure.message || "Couldn't undo the update. Try again." });
    } finally {
      setUpdating(false);
    }
  };

  // Only the slices the update changed go into the download or send.
  const tickOnlyChanged = () => {
    if (!updateMarks) return;
    const changed = new Set(updateMarks.changed);
    editMeta(meta.map((m, i) => {
      const next = { ...m };
      if (changed.has(i)) delete next.excluded; else next.excluded = true;
      return next;
    }));
  };

  // ---- save: automatic after each change, on the way out, or by the button ----
  const saveNow = useCallback(async ({ manual = false, keepalive = false } = {}) => {
    const { cuts: c, meta: m, image: img, project: proj, dirty: d } = latest.current;
    if (!img || savingRef.current || (!d && !manual)) return;
    savingRef.current = true;
    setSaving(true);
    const snapshot = snapshotOf(c, m); // edits made while saving stay unsaved and save next
    try {
      const payload = toSavePayload(c, m, img.width, img.height);
      const response = await saveSlices(taskId, payload, undefined, { keepalive });
      const slices = response?.slices || payload;
      setSavedSnapshot(snapshot);
      rememberExcluded(taskId, m);
      setProposalSource('saved');
      setSaveMessage({ kind: 'ok', text: 'Saved', manual });
      if (userId && proj) {
        const updated = { ...proj, result: { ...(proj.result || {}), slices } };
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
      setSaveMessage({ kind: 'error', text: "Couldn't save your changes. Press Save to try again." });
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }, [taskId, userId]);
  useEffect(() => { saveNowRef.current = saveNow; }, [saveNow]);

  // Autosave shortly after the last change, so a run of nudges is one save.
  // After a failed save, wait for the next edit or the Save button.
  useEffect(() => {
    if (!edited || !dirty || saving || saveMessage?.kind === 'error') return undefined;
    const timer = setTimeout(() => saveNow(), AUTOSAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [edited, dirty, saving, saveMessage, cuts, meta, saveNow]);

  // Leaving by any other route (Back button, a link): save what is pending.
  useEffect(() => () => {
    if (latest.current.dirty && latest.current.edited) saveNow({ keepalive: true });
  }, [saveNow]);

  const handleSave = () => saveNow({ manual: true });

  // ---- download ZIP: one PNG per slice/column + manifest.json ----
  const rects = useMemo(
    () => (image ? sliceRects(cuts, meta, image.width, image.height) : []),
    [cuts, meta, image]
  );

  // What Auto would pick for each slice; used for Per slice rows too.
  const autoPicks = useMemo(
    () => (sourceCanvas && image && (exportSettings.format === 'auto' || exportSettings.format === 'per-slice')
      ? autoFormats(sourceCanvas, cuts, image.width, image.height)
      : []),
    [sourceCanvas, image, cuts, exportSettings.format]
  );
  const perSlice = exportSettings.format === 'per-slice';

  // Real download size, worked out in the browser a moment after edits stop.
  // Unchanged slices come from the cache, so this stays quick while editing.
  const [sizes, setSizes] = useState(null);
  const sizeCache = useRef(new Map());
  useEffect(() => {
    if (!sourceCanvas || !image) return undefined;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const result = await estimateSizes({
          source: sourceCanvas, width: image.width, height: image.height, cuts, meta,
          format: exportSettings.format,
          cache: sizeCache.current, isCancelled: () => cancelled
        });
        if (!cancelled && result) setSizes(result);
      } catch { /* an estimate is optional */ }
    }, 600);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [sourceCanvas, image, cuts, meta, exportSettings.format]);

  // One line under Advanced: the total size and what the format saves.
  const sizeLine = (() => {
    if (!sizes || sizes.total === 0) return null;
    const total = `About ${formatBytes(sizes.total)}`;
    const vsPng = sizes.png - sizes.total;
    if ((exportSettings.format === 'auto' || perSlice) && vsPng > sizes.png * 0.05) {
      return `${total}, ${Math.round((vsPng / sizes.png) * 100)}% lighter than all PNG`;
    }
    const autoSaves = sizes.total - sizes.auto;
    if (exportSettings.format !== 'auto' && autoSaves > sizes.total * 0.1) {
      return `${total}. Auto would make it ${formatBytes(autoSaves)} lighter`;
    }
    return total;
  })();
  const setFormatOf = (i, format) => editMeta(meta.map((m, k) => {
    if (k !== i) return m;
    const next = { ...m };
    if (format === autoPicks[i]) delete next.format; else next.format = format; // matching Auto needs no override
    return next;
  }));

  const handleDownloadZip = async () => {
    const source = sourceCanvas;
    if (!source || !image) return;
    setDownloading(true);
    try {
      await downloadSlicesZip({ source, width: image.width, height: image.height, cuts, meta, filename: project?.filename, ...exportSettings });
      setDownloaded(true);
      trackEvent('export');
      clearTimeout(downloadedTimer.current);
      downloadedTimer.current = setTimeout(() => setDownloaded(false), 2400);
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
            <div className="loading" role="status">Loading…</div>
          ) : missingImage ? (
            <div className="editor-error editor-attach">
              <h1 className="display display--h3">Choose the original image</h1>
              <p>
                This project’s slices are saved in your account, but the design image is only kept in the
                browser it was uploaded from. Pick the same file to keep editing. It won’t use a credit.
              </p>
              {attachError && <div className="error-message" role="alert">{attachError}</div>}
              <div className="editor-attach-actions">
                <button
                  className="btn btn--primary"
                  onClick={() => attachInputRef.current?.click()}
                  disabled={attaching}
                >
                  {attaching ? 'Opening…' : 'Choose file'}
                </button>
                <button className="btn btn--quiet" onClick={() => navigate('/projects')}>Back to projects</button>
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
              <h1 className="display display--h3">This project could not be opened</h1>
              <div className="error-message" role="alert">{error}</div>
              <button className="btn btn--quiet" onClick={() => navigate('/projects')}>Back to projects</button>
            </div>
          )}
        </main>
      </div>
    );
  }

  const boundaries = [0, ...cuts, image.height];
  const sliceCount = boundaries.length - 1;
  const includedCount = meta.slice(0, sliceCount).filter(m => !m?.excluded).length;
  const someExcluded = includedCount < sliceCount;
  // Marks from the last design update, while the slices still line up with them.
  const marks = updateMarks && updateMarks.count === sliceCount
    ? { changed: new Set(updateMarks.changed), check: new Set(updateMarks.check) }
    : null;
  const sourceLabel = {
    saved: 'Your saved slices',
    model: "Model's proposal (not saved yet)",
    pixels: 'Detected from gaps (not saved yet)'
  }[proposalSource];

  return (
    <div className="editor-page">
      <Sidebar confirmLeave={confirmLeave} />

      <main className="editor-main">
        <h1 className="visually-hidden">Slice editor: {project?.filename || 'design'}</h1>
        <SliceCanvas
          image={image}
          sourceCanvas={sourceCanvas}
          cuts={cuts}
          meta={meta}
          onCutsChange={editCuts}
          onMetaChange={editMeta}
          marks={marks}
        />

        <aside className="editor-sidebar" aria-label="Slices">
          <div className="sidebar-header">
            <h2 className="display display--h3">Slices</h2>
            <span className="detection-count">{rects.length} pieces</span>
          </div>
          <div className="slicer-source">
            <div className="slicer-source-file">{project?.filename}</div>
            <div className="slicer-source-dims">{image.width} × {image.height}px</div>
            {sourceLabel && <div className="slicer-source-state">{sourceLabel}</div>}
            {proposalSource === 'model' && undetected > 0 && (
              <div className="slicer-source-state">
                {undetected === 1 ? '1 area was' : `${undetected} areas were`} not recognised and set to Body. Please check the slice types.
              </div>
            )}
            {updateInfo?.stored && (
              <div className="design-update">
                {marks && (
                  <p className="design-update-result" role="status">
                    Design updated: {marks.changed.size === 0
                      ? 'no slices changed.'
                      : `${marks.changed.size === 1 ? '1 slice' : `${marks.changed.size} slices`} changed.`}
                    {marks.check.size > 0 && ` Check ${marks.check.size === 1 ? 'the slice' : `the ${marks.check.size} slices`} marked Check.`}
                    {marks.changed.size > 0 && marks.changed.size < sliceCount && (
                      <> <button type="button" className="text-link design-update-tick" onClick={tickOnlyChanged}>Tick only these</button></>
                    )}
                  </p>
                )}
                <div className="design-update-actions">
                  <button
                    type="button"
                    className="reset-link"
                    onClick={() => updateInputRef.current?.click()}
                    disabled={updating || updateInfo.left <= 0}
                    title="Edited the design? Upload the new version and your slices stay where they are."
                    aria-describedby="design-update-left"
                  >
                    {updating ? 'Updating design…' : 'Update design'}
                  </button>
                  <span id="design-update-left" className="design-update-left">
                    {updateInfo.left > 0 ? `${updateInfo.left} free ${updateInfo.left === 1 ? 'update' : 'updates'} left` : 'No free updates left'}
                  </span>
                  {updateInfo.canUndo && (
                    <button type="button" className="reset-link" onClick={handleUndoUpdate} disabled={updating}>
                      Undo update
                    </button>
                  )}
                </div>
                {updateError && (
                  <div className="error-message" role="alert">
                    {updateError.text}
                    {updateError.newProject && <> <Link to="/projects" className="text-link">Go to Projects</Link></>}
                  </div>
                )}
                <input
                  ref={updateInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  hidden
                  onChange={e => { handleUpdateDesign(e.target.files?.[0]); e.target.value = ''; }}
                />
              </div>
            )}
          </div>

          <div className="slice-list-all">
            <label className="slice-list-all-label">
              <input
                ref={el => { if (el) el.indeterminate = includedCount > 0 && someExcluded; }}
                type="checkbox"
                className="slice-item-include"
                checked={!someExcluded}
                onChange={toggleAllExcluded}
              />
              All slices
            </label>
            <span className="slice-list-all-count">{includedCount} of {sliceCount} in download</span>
          </div>

          <div className="slice-list">
            {boundaries.slice(0, -1).map((y0, i) => {
              const y1 = boundaries[i + 1];
              const m = meta[i] || { cls: 1, xCuts: [] };
              const cls = classOf(m.cls);
              const columns = m.xCuts.length + 1;
              return (
                <div
                  key={i}
                  className={`slice-item ${m.excluded ? 'is-excluded' : ''}`}
                  onKeyDown={(e) => {
                    // X includes or leaves out the slice whose row has focus.
                    if ((e.key === 'x' || e.key === 'X') && !e.metaKey && !e.ctrlKey && !e.altKey && e.target.tagName !== 'SELECT') {
                      e.preventDefault();
                      toggleExcluded(i);
                    }
                  }}
                >
                  <input
                    type="checkbox"
                    className="slice-item-include"
                    checked={!m.excluded}
                    onChange={() => toggleExcluded(i)}
                    aria-label={`Include slice ${i + 1} in the download`}
                    title="Include in the download (X)"
                  />
                  <span className="slice-item-dot" style={{ backgroundColor: cls.color }} aria-hidden="true" />
                  <select
                    value={m.cls}
                    onChange={(e) => setClassOf(i, Number(e.target.value))}
                    className="slice-item-class"
                    aria-label={`Slice ${i + 1} type`}
                  >
                    {CLASSES.map(c => (
                      <option key={c.id} value={c.id} disabled={c.id === FOOTER_ID && i !== meta.length - 1}>
                        {c.name}{c.id === FOOTER_ID && i !== meta.length - 1 ? ' (last slice only)' : ''}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className={`slice-item-cols ${columns > 1 ? 'active' : ''}`}
                    onClick={() => cycleColumns(i)}
                    title={`Split into columns (click to cycle 1 to ${MAX_COLUMNS}); drag dividers on the image`}
                    aria-label={`Slice ${i + 1}: ${columns} ${columns === 1 ? 'column' : 'columns'}. Change columns`}
                  >
                    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
                      <rect x="1.75" y="2.25" width="10.5" height="9.5" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
                      <path d="M5.25 2.5v9M8.75 2.5v9" stroke="currentColor" strokeWidth="1.5" />
                    </svg>
                    {columns}
                  </button>
                  {perSlice && !m.excluded && (() => {
                    const f = formatOfSlice('per-slice', m, autoPicks[i]);
                    const other = f === 'png' ? 'jpg' : 'png';
                    return (
                      <button
                        type="button"
                        className={`slice-item-format ${m.format ? 'is-set' : ''}`}
                        onClick={() => setFormatOf(i, other)}
                        title={`File format${m.format ? '' : ' (Auto pick)'}. Click for ${other.toUpperCase()}`}
                        aria-label={`Slice ${i + 1} file format: ${f.toUpperCase()}${m.format ? '' : ', Auto pick'}. Change to ${other.toUpperCase()}`}
                      >
                        {f.toUpperCase()}
                      </button>
                    );
                  })()}
                  <span className="slice-item-size" title={`${y1 - y0}px tall`}>
                    {marks?.check.has(i)
                      ? <span className="slice-item-mark is-check" title={`${y1 - y0}px tall. A cut here moved in the design update; check it`}>Check</span>
                      : marks?.changed.has(i)
                        ? <span className="slice-item-mark" title={`${y1 - y0}px tall. Changed in the design update`}>Changed</span>
                        : m.excluded ? 'Skipped' : perSlice ? null : `${y1 - y0}px`}
                    {!m.excluded && sizes?.perSlice[i] > HEAVY_SLICE_BYTES && (
                      <span className="slice-item-warn" title={`About ${formatBytes(sizes.perSlice[i])}; large images load slowly on phones`}>
                        <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
                          <path d="M7 1.75L12.75 12H1.25L7 1.75Z" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
                          <path d="M7 5.5v3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                          <circle cx="7" cy="10.25" r="0.75" fill="currentColor" />
                        </svg>
                        <span className="visually-hidden">About {formatBytes(sizes.perSlice[i])}; large images load slowly on phones</span>
                      </span>
                    )}
                    {y1 - y0 > OUTLOOK_LIMIT && (
                      <span className="slice-item-warn" title={`Taller than ${OUTLOOK_LIMIT}px; Outlook may crop it`}>
                        <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
                          <path d="M7 1.75L12.75 12H1.25L7 1.75Z" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
                          <path d="M7 5.5v3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                          <circle cx="7" cy="10.25" r="0.75" fill="currentColor" />
                        </svg>
                        <span className="visually-hidden">Taller than {OUTLOOK_LIMIT}px; Outlook may crop it</span>
                      </span>
                    )}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="sidebar-actions">
            {saveMessage?.kind === 'error' && <div className="save-error" role="alert">{saveMessage.text}</div>}
            {/* Success is shown on the buttons themselves; this tells screen readers. */}
            <div className="visually-hidden" role="status">
              {saveMessage?.kind === 'ok' && saveMessage.manual ? 'Slices saved' : ''}{downloaded ? ' ZIP downloaded' : ''}
            </div>
            <p className="autosave-note">Changes save automatically</p>
            <button
              type="button"
              className={`btn btn--quiet ${saveMessage?.kind === 'ok' && saveMessage.manual && !dirty ? 'is-confirmed' : ''}`}
              onClick={handleSave}
              disabled={saving || !dirty}
            >
              {saving ? 'Saving…' : dirty ? 'Save' : saveMessage?.kind === 'ok' ? <><CheckIcon />Saved</> : 'Saved'}
            </button>
            <ExportSettings
              width={image?.width}
              settings={exportSettings}
              onChange={changeExportSettings}
              sizeNote={includedCount > 0 ? sizeLine : null}
            />
            {/* Sending to the email platform is the main action; the ZIP is the fallback. */}
            <SendToKlaviyo
              disabled={!sourceCanvas || rects.length === 0 || includedCount === 0}
              exportArgs={{ source: sourceCanvas, width: image?.width, height: image?.height, cuts, meta, filename: project?.filename, ...exportSettings }}
            />
            <button
              type="button"
              className={`btn btn--quiet download-btn ${downloaded ? 'is-confirmed' : ''}`}
              onClick={handleDownloadZip}
              disabled={downloading || rects.length === 0 || includedCount === 0}
            >
              {downloading
                ? 'Creating ZIP…'
                : downloaded
                  ? <><CheckIcon />Downloaded</>
                  : someExcluded ? `Download ${includedCount} of ${sliceCount} slices` : 'Download ZIP'}
            </button>
            {includedCount === 0 && <p className="autosave-note">Tick at least one slice to send or download.</p>}
            <button type="button" className="reset-link" onClick={resetToModel}>
              Reset to suggested slices
            </button>
            {debug && (
              <button type="button" className="reset-link" onClick={copyDebugInfo}>
                {debugCopied ? 'Copied debug info' : 'Copy debug info'}
              </button>
            )}
            {debugText && (
              <textarea className="debug-text" readOnly value={debugText} onFocus={e => e.target.select()} aria-label="Debug info" />
            )}
          </div>
        </aside>
      </main>
    </div>
  );
}
