// Projects (/projects): the signed-in home page.
//
// Top: uploads in this browser that haven't finished slicing yet (pick, slice,
// watch progress). Below: every project on the server, newest first. Full
// images live only in the browser that uploaded them; the backend keeps the
// results and a small thumbnail. Projects from another device show that
// thumbnail, but opening one asks for the original file (see Editor.jsx).

import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Sidebar from '../components/Sidebar';
import { useAuth } from '../hooks/useAuth';
import { useHiddenProjects } from '../hooks/useHiddenProjects';
import {
  getItem as sessionGet,
  setItem as sessionSet,
  getAll as sessionGetAll,
  clearLegacyStorage
} from '../lib/sessionStore';
import { submitPrediction, getTaskStatus, getMe, isQuotaExceeded, fetchPredictions, prewarmEngine } from '../lib/api';
import './Projects.css';
import { fitForUpload } from '../lib/uploadImage';
import { trackEvent } from '../lib/analytics';
import { UPLOAD_EVENT } from '../components/GettingStarted';

const UPLOAD_STATE_KEY = '__upload_state';
const TERMINAL = ['completed', 'failed'];

function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2);
}

function formatTime(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function formatDate(value) {
  if (!value) return '';
  return new Date(value).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function readFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = e => resolve(e.target.result);
    reader.onerror = () => reject(new Error('Could not read the file'));
    reader.readAsDataURL(file);
  });
}

const TOAST_MS = 6000;

const TrashIcon = () => (
  <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path d="M2.5 4H13.5M6.5 4V2.75H9.5V4M4 4L4.75 13.5H11.25L12 4M6.75 6.75V11M9.25 6.75V11"
      stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const STATUS_LABEL = { pending: 'Queued', processing: 'Slicing', completed: 'Ready', failed: 'Failed' };

export default function Projects() {
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const userId = user?.id;

  const [isDragOver, setIsDragOver] = useState(false);
  const [uploads, setUploads] = useState([]);
  const [restored, setRestored] = useState(false);
  const uploadsRef = useRef(uploads);
  const fileInputRef = useRef(null);

  const [history, setHistory] = useState([]);
  const [historyState, setHistoryState] = useState('loading'); // loading | ready | error
  const [thumbs, setThumbs] = useState({}); // taskId -> image data URL cached in this browser
  const [brokenPreviews, setBrokenPreviews] = useState(() => new Set()); // thumbnail links that failed to load
  const [query, setQuery] = useState('');

  const [quota, setQuota] = useState(null);

  const { hidden, hide, restore } = useHiddenProjects();
  const [toast, setToast] = useState(null); // { text, undo?: taskId, error?: bool }
  const [showRemoved, setShowRemoved] = useState(false);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  const removeProject = async project => {
    const name = project.original_filename || 'Untitled';
    setToast({ text: `Removed “${name}” from your history.`, undo: project.task_id });
    try {
      await hide(project.task_id);
    } catch (error) {
      console.error('Failed to remove project:', error);
      setToast({ text: `Couldn't remove “${name}”. Please try again.`, error: true });
    }
  };

  const restoreProject = async (taskId, name) => {
    setToast(null);
    try {
      await restore(taskId);
    } catch (error) {
      console.error('Failed to restore project:', error);
      setToast({ text: `Couldn't restore “${name || 'project'}”. Please try again.`, error: true });
    }
  };

  useEffect(() => { uploadsRef.current = uploads; }, [uploads]);
  // The getting-started checklist's "Upload an email" opens the file picker.
  useEffect(() => {
    const openPicker = () => fileInputRef.current?.click();
    window.addEventListener(UPLOAD_EVENT, openPicker);
    return () => window.removeEventListener(UPLOAD_EVENT, openPicker);
  }, []);
  // Wake the slicing engine while the person picks a file (lib/api.js).
  useEffect(() => { if (userId) prewarmEngine(); }, [userId]);

  // ---- server data ----
  const refreshQuota = useCallback(async () => {
    if (!userId) return;
    try {
      const me = await getMe();
      setQuota({
        total: me.monthly_quota_total,
        used: me.monthly_quota_used,
        remaining: me.monthly_quota_remaining ?? Math.max(0, me.monthly_quota_total - me.monthly_quota_used),
        periodEnd: me.usage_period_end,
        plan: me.subscription_plan,
        enforced: Boolean(me.usage_enforcement_enabled)
      });
    } catch (error) {
      console.error('Failed to load quota:', error);
    }
  }, [userId]);

  const loadHistory = useCallback(async () => {
    if (!userId) return;
    try {
      const data = await fetchPredictions({ limit: 100 });
      const list = Array.isArray(data?.predictions) ? data.predictions : [];
      list.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
      setHistory(list);
      setHistoryState('ready');
    } catch (error) {
      if (error?.status === 401) return; // the API client sends the user to sign in
      console.error('Failed to load projects:', error);
      setHistoryState('error');
    }
  }, [userId]);

  const loadThumbs = useCallback(async () => {
    if (!userId) return;
    try {
      const cached = await sessionGetAll(userId);
      setThumbs(Object.fromEntries(cached.filter(c => c.imageDataUrl).map(c => [c.taskId, c.imageDataUrl])));
    } catch (error) {
      console.error('Failed to read cached images:', error);
    }
  }, [userId]);

  useEffect(() => {
    if (authLoading || !userId) return;
    // Old, unscoped storage only. (This used to clear the user's own saved
    // uploads and project images on every visit.)
    clearLegacyStorage().catch(error => console.error('Failed to clear legacy storage:', error));
    refreshQuota();
    loadHistory();
    loadThumbs();
  }, [authLoading, userId, refreshQuota, loadHistory, loadThumbs]);

  // ---- uploads in this browser: restore, then save on every change ----
  useEffect(() => {
    if (authLoading || !userId) return undefined;
    let active = true;
    (async () => {
      try {
        const saved = await sessionGet(userId, UPLOAD_STATE_KEY);
        if (!active) return;
        if (Array.isArray(saved)) {
          setUploads(saved.map(upload => ({
            ...upload,
            status: upload.status === 'processing' && !upload.taskId ? 'pending' : upload.status
          })));
        }
      } catch (error) {
        console.error('Failed to restore uploads:', error);
      } finally {
        if (active) setRestored(true);
      }
    })();
    return () => { active = false; };
  }, [authLoading, userId]);

  useEffect(() => {
    if (!restored || !userId) return undefined;
    // Finished uploads are in the project list (and the image cache) already.
    const pending = uploads.filter(u => u.status !== 'success');
    const timer = setTimeout(() => {
      sessionSet(userId, UPLOAD_STATE_KEY, pending).catch(error => {
        console.error('Failed to save uploads:', error);
      });
    }, 300);
    return () => clearTimeout(timer);
  }, [uploads, restored, userId]);

  // ---- elapsed-time ticker for slicing uploads ----
  const processingCount = uploads.filter(u => u.status === 'processing' && u.taskId).length;
  useEffect(() => {
    if (processingCount === 0) return undefined;
    const interval = setInterval(() => {
      setUploads(prev => prev.map(upload => (
        upload.status === 'processing' && upload.startTime
          ? { ...upload, elapsedSeconds: Math.floor((Date.now() - upload.startTime) / 1000) }
          : upload
      )));
    }, 1000);
    return () => clearInterval(interval);
  }, [processingCount]);

  // ---- poll the backend while uploads are slicing ----
  useEffect(() => {
    if (authLoading || !userId || processingCount === 0) return undefined;
    const interval = setInterval(() => {
      uploadsRef.current
        .filter(u => u.status === 'processing' && u.taskId)
        .forEach(async upload => {
          try {
            const data = await getTaskStatus(upload.taskId);
            if (!data) return;
            if (data.status === 'SUCCESS' && data.result) {
              await sessionSet(userId, upload.taskId, {
                taskId: upload.taskId,
                imageDataUrl: upload.imageDataUrl,
                filename: upload.file?.name || 'unknown.png',
                result: data.result,
                createdAt: new Date().toISOString()
              });
              setThumbs(prev => ({ ...prev, [upload.taskId]: upload.imageDataUrl }));
              setUploads(prev => prev.map(u => (u.id === upload.id ? { ...u, status: 'success', result: data.result } : u)));
              refreshQuota();
              loadHistory();
            } else if (data.status === 'FAILURE') {
              setUploads(prev => prev.map(u => (u.id === upload.id ? { ...u, status: 'error', error: data.error || 'Slicing failed' } : u)));
              refreshQuota(); // failed images release their credit
              loadHistory();
            }
          } catch (error) {
            console.error('Failed to check slicing status:', error);
          }
        });
    }, 1500);
    return () => clearInterval(interval);
  }, [authLoading, userId, processingCount, refreshQuota, loadHistory]);

  // ---- adding files ----
  const addFiles = useCallback(async files => {
    const images = Array.from(files || []).filter(file => file.type.startsWith('image/'));
    for (const file of images) {
      try {
        const imageDataUrl = await readFile(file);
        setUploads(prev => [...prev, {
          id: generateId(),
          file: { name: file.name, type: file.type },
          imageDataUrl,
          status: 'pending',
          taskId: null,
          result: null,
          error: null,
          startTime: null,
          elapsedSeconds: 0
        }]);
      } catch (error) {
        console.error('Failed to read file:', error);
      }
    }
  }, []);

  useEffect(() => {
    const handlePaste = e => {
      const files = Array.from(e.clipboardData?.items || [])
        .filter(item => item.type.startsWith('image/'))
        .map(item => item.getAsFile())
        .filter(Boolean);
      if (files.length) addFiles(files);
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [addFiles]);

  const dropProps = {
    onDragOver: e => { e.preventDefault(); setIsDragOver(true); },
    onDragLeave: () => setIsDragOver(false),
    onDrop: e => { e.preventDefault(); setIsDragOver(false); addFiles(e.dataTransfer.files); }
  };

  // ---- slicing ----
  const startSlicing = async uploadId => {
    const upload = uploadsRef.current.find(u => u.id === uploadId);
    if (!upload || !userId) return;

    setUploads(prev => prev.map(u => (
      u.id === uploadId
        ? { ...u, status: 'processing', startTime: Date.now(), elapsedSeconds: 0, error: null, quotaExceeded: false }
        : u
    )));

    try {
      const blob = await (await fetch(upload.imageDataUrl)).blob();
      // Over the server's limit? Send a lighter copy at the same size; the
      // original stays here for the editor and export.
      const { file } = await fitForUpload(blob, upload.file.name, upload.file.type || blob.type);
      const data = await submitPrediction(file);
      if (!data?.task_id) throw new Error('The server did not start slicing. Please try again.');
      trackEvent('upload');
      setUploads(prev => prev.map(u => (u.id === uploadId ? { ...u, taskId: data.task_id } : u)));
      refreshQuota();
    } catch (err) {
      const quotaHit = isQuotaExceeded(err);
      setUploads(prev => prev.map(u => (
        u.id === uploadId
          ? {
              ...u,
              // Back to 'pending' so the user can retry after upgrading / next period.
              status: quotaHit ? 'pending' : 'error',
              error: err.message || 'Upload failed',
              quotaExceeded: quotaHit
            }
          : u
      )));
      if (quotaHit) refreshQuota();
    }
  };

  const sliceAll = () => {
    uploads.filter(u => u.status === 'pending' && !u.quotaExceeded).forEach(u => startSlicing(u.id));
  };

  const retry = uploadId => {
    setUploads(prev => prev.map(u => (u.id === uploadId ? { ...u, status: 'pending', error: null } : u)));
  };

  const removeUpload = uploadId => setUploads(prev => prev.filter(u => u.id !== uploadId));

  const openProject = project => {
    const imageDataUrl = thumbs[project.task_id];
    navigate(`/editor/${project.task_id}`, imageDataUrl ? {
      state: { imageDataUrl, filename: project.original_filename, result: project.results }
    } : undefined);
  };

  // ---- derived lists ----
  const finishedOnServer = useMemo(
    () => new Set(history.filter(p => TERMINAL.includes(p.status)).map(p => p.task_id)),
    [history]
  );
  // Hide an upload once the server list shows it as finished.
  const activeUploads = uploads.filter(u => !(u.taskId && finishedOnServer.has(u.taskId)));
  const pendingCount = activeUploads.filter(u => u.status === 'pending' && !u.quotaExceeded).length;

  const keptHistory = useMemo(() => history.filter(p => !hidden.has(p.task_id)), [history, hidden]);
  const removedHistory = useMemo(() => history.filter(p => hidden.has(p.task_id)), [history, hidden]);
  const visibleHistory = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? keptHistory.filter(p => (p.original_filename || '').toLowerCase().includes(q)) : keptHistory;
  }, [keptHistory, query]);

  if (authLoading) {
    return (
      <div className="projects-page">
        <Sidebar />
        <main className="projects-main"><div className="projects-dim">Loading…</div></main>
      </div>
    );
  }

  return (
    <div className="projects-page" {...dropProps}>
      <Sidebar />

      <main className="projects-main">
        <div className="projects-content">
          <header className="projects-header">
            <h1 className="display display--h2">Projects</h1>
            <button type="button" className="btn btn--primary" onClick={() => fileInputRef.current?.click()}>
              Upload designs
            </button>
          </header>

          {quota && (
            <div className={`quota-banner ${quota.remaining === 0 ? 'quota-empty' : ''}`} role="status">
              {quota.remaining === 0
                ? `You have used all ${quota.total} emails for this period${
                    quota.enforced && quota.plan === 'free' ? '. Upgrade your plan to continue.' : '.'
                  }`
                : `${quota.remaining} of ${quota.total} emails left this period`}
              {quota.periodEnd && <span className="quota-reset">Resets {formatDate(quota.periodEnd)}</span>}
              {quota.plan === 'free' && <Link to="/billing" className="quota-link">View plans</Link>}
            </div>
          )}

          <label
            className={`dropzone ${isDragOver ? 'drag-over' : ''}`}
            onClick={e => { e.preventDefault(); fileInputRef.current?.click(); }}
          >
            <div className="drop-left">
              <div className="icon-image"></div>
              <span>Drag, paste or click to add email designs (PNG or JPG, several at once)</span>
            </div>
            <div className="drop-right">
              <div className="icon-upload"></div>
              <span>Upload</span>
            </div>
          </label>

          {activeUploads.length > 0 && (
            <section className="projects-section">
              <div className="projects-section-head">
                <h2 className="display display--h3">Uploads</h2>
                {pendingCount > 1 && (
                  <button type="button" className="btn btn--quiet btn--sm" onClick={sliceAll}>
                    Slice all {pendingCount}
                  </button>
                )}
              </div>
              <div className="upload-grid">
                {activeUploads.map(upload => (
                  <div key={upload.id} className={`upload-card ${upload.status}`}>
                    <div className="upload-preview">
                      <img src={upload.imageDataUrl} alt="" />
                      {upload.status !== 'processing' && (
                        <button className="remove-btn" onClick={() => removeUpload(upload.id)} title="Remove from uploads" aria-label={`Remove ${upload.file?.name}`}>
                          <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M3 3l8 8M11 3l-8 8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
                        </button>
                      )}
                    </div>
                    <div className="upload-info">
                      <div className="upload-filename" title={upload.file?.name}>{upload.file?.name || 'Untitled'}</div>
                      <div className="upload-status-row">
                        {upload.status === 'pending' && (
                          <button
                            className="btn btn--primary btn--sm slice-btn"
                            onClick={() => startSlicing(upload.id)}
                            disabled={upload.quotaExceeded}
                            title={upload.quotaExceeded ? upload.error : 'Uses 1 email from your plan'}
                          >
                            {upload.quotaExceeded ? 'Quota reached' : 'Slice'}
                          </button>
                        )}
                        {upload.status === 'processing' && (
                          <div className="status processing">
                            <span className="spinner"></span>
                            <span>Slicing</span>
                            <span className="timer">{formatTime(upload.elapsedSeconds || 0)}</span>
                          </div>
                        )}
                        {upload.status === 'success' && (
                          <button className="btn btn--quiet btn--sm view-editor-btn" onClick={() => navigate(`/editor/${upload.taskId}`, {
                            state: { imageDataUrl: upload.imageDataUrl, filename: upload.file?.name, result: upload.result }
                          })}>
                            Open editor
                          </button>
                        )}
                        {upload.status === 'error' && (
                          <div className="upload-error">
                            <span className="status error">Failed</span>
                            <button className="btn btn--quiet btn--sm view-editor-btn" onClick={() => retry(upload.id)}>Try again</button>
                          </div>
                        )}
                      </div>
                      {upload.status === 'error' && upload.error && <div className="upload-error-text">{upload.error}</div>}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section className="projects-section">
            <div className="projects-section-head">
              <h2 className="display display--h3">
                History
                {historyState === 'ready' && <span className="projects-count">{keptHistory.length}</span>}
              </h2>
              {keptHistory.length > 6 && (
                <input
                  type="search"
                  className="brand-field projects-search"
                  placeholder="Search by file name"
                  aria-label="Search projects by file name"
                  value={query}
                  onChange={e => setQuery(e.target.value)}
                />
              )}
            </div>

            {historyState === 'loading' && <div className="projects-dim">Loading your projects…</div>}
            {historyState === 'error' && (
              <div className="projects-notice" role="alert">
                <span>Could not load your projects.</span>
                <button type="button" className="btn btn--quiet btn--sm" onClick={() => { setHistoryState('loading'); loadHistory(); }}>Try again</button>
              </div>
            )}
            {historyState === 'ready' && keptHistory.length === 0 && (
              <div className="projects-dim">No projects yet. Add an email design above and press Slice to get started.</div>
            )}
            {historyState === 'ready' && keptHistory.length > 0 && visibleHistory.length === 0 && (
              <div className="projects-dim">No projects match “{query}”.</div>
            )}

            {visibleHistory.length > 0 && (
              <div className="upload-grid">
                {visibleHistory.map(project => {
                  const thumb = thumbs[project.task_id];
                  // Card picture only. Never pass thumbnail_url to the editor:
                  // it is a small crop, not the design.
                  const serverPreview = brokenPreviews.has(project.thumbnail_url) ? null : project.thumbnail_url;
                  const ready = project.status === 'completed';
                  const saved = Array.isArray(project.results?.slices) && project.results.slices.length > 0;
                  return (
                    <div key={project.task_id} className={`upload-card project-card ${project.status}`}>
                      <button
                        type="button"
                        className="project-remove"
                        onClick={() => removeProject(project)}
                        title="Remove from history"
                        aria-label={`Remove ${project.original_filename || 'project'} from history`}
                      >
                        <TrashIcon />
                      </button>
                      <button
                        type="button"
                        className="upload-preview project-open"
                        onClick={() => ready && openProject(project)}
                        disabled={!ready}
                        aria-label={`Open ${project.original_filename}`}
                      >
                        {thumb ? (
                          <img src={thumb} alt="" />
                        ) : serverPreview ? (
                          <img
                            src={serverPreview}
                            alt=""
                            loading="lazy"
                            onError={() => setBrokenPreviews(prev => new Set(prev).add(serverPreview))}
                          />
                        ) : (
                          <div className="project-placeholder">
                            <div className="icon-image"></div>
                            <span>No preview</span>
                          </div>
                        )}
                      </button>
                      <div className="upload-info">
                        <div className="upload-filename" title={project.original_filename}>{project.original_filename || 'Untitled'}</div>
                        <div className="project-meta">
                          <span>
                            {formatDate(project.created_at)}
                            {project.uploaded_by && !project.uploaded_by_you ? ` · ${project.uploaded_by}` : ''}
                          </span>
                          <span className={`project-status ${project.status}`}>
                            {ready && saved ? 'Saved' : STATUS_LABEL[project.status] || project.status}
                          </span>
                        </div>
                        {ready && (
                          <button type="button" className="btn btn--quiet btn--sm view-editor-btn" onClick={() => openProject(project)}>
                            {thumb || project.has_image ? 'Open editor' : 'Open with original file'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {removedHistory.length > 0 && (
              <div className="projects-removed">
                <button
                  type="button"
                  className="projects-removed-toggle"
                  onClick={() => setShowRemoved(v => !v)}
                  aria-expanded={showRemoved}
                >
                  {showRemoved ? '▾' : '▸'} Removed projects ({removedHistory.length})
                </button>
                {showRemoved && (
                  <ul className="projects-removed-list">
                    {removedHistory.map(project => (
                      <li key={project.task_id}>
                        <span className="upload-filename" title={project.original_filename}>{project.original_filename || 'Untitled'}</span>
                        <span className="projects-dim">{formatDate(project.created_at)}</span>
                        <button
                          type="button"
                          className="btn btn--quiet btn--sm"
                          onClick={() => restoreProject(project.task_id, project.original_filename)}
                        >
                          Restore
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </section>
        </div>

        {toast && (
          <div className={`projects-toast ${toast.error ? 'error' : ''}`} role="status">
            <span>{toast.text}</span>
            {toast.undo && (
              <button
                type="button"
                className="projects-toast-undo"
                onClick={() => restoreProject(toast.undo)}
              >
                Undo
              </button>
            )}
          </div>
        )}

        <input
          ref={fileInputRef}
          className="file-input"
          type="file"
          accept="image/*"
          multiple
          onChange={e => { addFiles(e.target.files); e.target.value = ''; }}
        />
      </main>
    </div>
  );
}
