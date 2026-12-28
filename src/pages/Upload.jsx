import { useState, useRef, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Sidebar from '../components/Sidebar';
import { useAuth } from '../hooks/useAuth';
import {
  getItem as sessionGet,
  setItem as sessionSet,
  removeItem as sessionRemove,
  clearUserSession
} from '../lib/sessionStore';
import { submitPrediction, getTaskStatus, getMe, isQuotaExceeded } from '../lib/api';
import './Upload.css';

function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).substr(2);
}

function formatTime(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export default function Upload() {
  const [isDragOver, setIsDragOver] = useState(false);
  const [uploads, setUploads] = useState([]);
  const fileInputRef = useRef(null);
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const userId = user?.id;

  // Track latest uploads in a ref for save-on-unmount
  const uploadsRef = useRef(uploads);
  uploadsRef.current = uploads;

  // Monthly image quota (from GET /me). Null until loaded or if /me fails.
  const [quota, setQuota] = useState(null);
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

  useEffect(() => {
    if (!authLoading) refreshQuota();
  }, [authLoading, refreshQuota]);

  // Save uploads to session store on user change or unmount (captures the latest state)
  useEffect(() => {
    return () => {
      if (!userId || uploadsRef.current.length === 0) return;
      sessionSet(userId, '__upload_state', uploadsRef.current).catch(error => {
        console.error('Failed to persist uploads on unmount:', error);
      });
    };
  }, [userId]);

  // Restore uploads from session store when user changes
  useEffect(() => {
    if (authLoading) return;
    if (!userId) {
      setUploads([]);
      return;
    }
    let active = true;
    (async () => {
      try {
        const restored = await sessionGet(userId, '__upload_state');
        if (!active || !Array.isArray(restored)) return;
        setUploads(
          restored.map(upload => ({
            ...upload,
            file: {
              name: upload.file?.name || 'unknown.png',
              type: upload.file?.type || 'image/png'
            },
            status: upload.status === 'processing' && !upload.taskId ? 'pending' : upload.status
          }))
        );
      } catch (error) {
        console.error('Failed to restore uploads:', error);
      }
    })();
    return () => {
      active = false;
    };
  }, [authLoading, userId]);

  // Wipe legacy storage that pre-dated user-scoped namespacing
  useEffect(() => {
    if (userId) {
      clearUserSession(userId).catch(error => {
        console.error('Failed to clear legacy uploads:', error);
      });
    }
  }, [userId]);

  // Timer update - runs every second
  useEffect(() => {
    const interval = setInterval(() => {
      setUploads(prev =>
        prev.map(upload => {
          if (upload.status === 'processing' && upload.startTime) {
            const elapsed = Math.floor((Date.now() - upload.startTime) / 1000);
            return { ...upload, elapsedSeconds: elapsed };
          }
          return upload;
        })
      );
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  // Polling effect - runs every 1.5s while processing uploads exist
  const intervalRef = useRef(null);
  const processingCount = uploads.filter(u => u.status === 'processing' && u.taskId).length;

  useEffect(() => {
    if (authLoading) return;

    if (processingCount === 0) {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
      return;
    }

    if (intervalRef.current) return;

    intervalRef.current = setInterval(async () => {
      if (!userId) return;

      const currentProcessing = uploadsRef.current.filter(
        u => u.status === 'processing' && u.taskId
      );

      if (currentProcessing.length === 0) return;

      currentProcessing.forEach(async upload => {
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
            setUploads(prev => prev.map(u =>
              u.id === upload.id ? { ...u, status: 'success', result: data.result } : u
            ));
            refreshQuota();
          } else if (data.status === 'FAILURE') {
            setUploads(prev => prev.map(u =>
              u.id === upload.id ? { ...u, status: 'error', error: data.error || 'Failed' } : u
            ));
            refreshQuota(); // failed images release their credit
          }
        } catch (e) {
          console.error('[POLL] Fetch error:', e);
        }
      });
    }, 1500);

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, [authLoading, processingCount, userId, refreshQuota]);

  // Paste handler
  useEffect(() => {
    const handlePaste = (e) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            handleFile(file);
          }
        }
      }
    };

    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, []);

  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDragOver(true);
  };

  const handleDragLeave = () => {
    setIsDragOver(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragOver(false);
    const file = e.dataTransfer.files[0];
    if (file && file.type.startsWith('image/')) {
      handleFile(file);
    }
  };

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      handleFile(file);
    }
  };

  const handleFile = (file) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const imageDataUrl = e.target.result;
      const newUpload = {
        id: generateId(),
        file: { name: file.name, type: file.type }, // Store just file info, not the file object
        previewUrl: imageDataUrl, // Use data URL directly so it survives refresh
        imageDataUrl,
        status: 'pending',
        taskId: null,
        result: null,
        error: null,
        startTime: null,
        elapsedSeconds: 0
      };
      console.log('[UPLOAD] New file added:', file.name);
      setUploads(prev => [...prev, newUpload]);
    };
    reader.readAsDataURL(file);
  };

  const handleSliceClick = async uploadId => {
    const upload = uploadsRef.current.find(u => u.id === uploadId);
    if (!upload || !userId) {
      console.log('[SLICE] Cannot slice without a signed-in user or upload.');
      return;
    }

    console.log('[SLICE] Starting slice for:', uploadId);

    setUploads(prev =>
      prev.map(u =>
        u.id === uploadId
          ? { ...u, status: 'processing', startTime: Date.now(), elapsedSeconds: 0, error: null }
          : u
      )
    );

    try {
      const response = await fetch(upload.imageDataUrl);
      const blob = await response.blob();
      const file = new File([blob], upload.file.name, { type: upload.file.type });
      const data = await submitPrediction(file);

      if (!data?.task_id) {
        throw new Error('Backend did not return a task id');
      }

      console.log('[SLICE] Got task_id:', data.task_id);

      setUploads(prev =>
        prev.map(u =>
          u.id === uploadId
            ? { ...u, taskId: data.task_id }
            : u
        )
      );
      refreshQuota();
    } catch (err) {
      console.error('[SLICE] Error:', err.message);
      const quotaHit = isQuotaExceeded(err);
      setUploads(prev =>
        prev.map(u =>
          u.id === uploadId
            ? {
                ...u,
                // Back to 'pending' so the user can retry after upgrading / next period.
                status: quotaHit ? 'pending' : 'error',
                error: err.message || 'Upload failed',
                quotaExceeded: quotaHit
              }
            : u
        )
      );
      if (quotaHit) refreshQuota();
    }
  };

  const handleRemove = uploadId => {
    setUploads(prev => {
      const upload = prev.find(u => u.id === uploadId);
      if (userId && upload?.taskId) {
        sessionRemove(userId, upload.taskId).catch(error => {
          console.error('Failed to remove cached project:', error);
        });
      }
      return prev.filter(u => u.id !== uploadId);
    });
  };

  if (authLoading) {
    return (
      <div className="upload-page">
        <Sidebar showBack={true} onBackClick={() => navigate('/catalog')} />
        <main className="upload-main">
          <div className="loading">Loading...</div>
        </main>
      </div>
    );
  }

  return (
    <div className="upload-page">
      <Sidebar showBack={true} onBackClick={() => navigate('/catalog')} />

      <main className="upload-main">
        {quota && (
          <div
            className={`quota-banner ${quota.remaining === 0 ? 'quota-empty' : ''}`}
            role="status"
          >
            {quota.remaining === 0
              ? `You have used all ${quota.total} images for this period${
                  quota.enforced && quota.plan === 'free' ? '. Upgrade your plan to continue.' : '.'
                }`
              : `${quota.remaining} of ${quota.total} images left this period`}
            {quota.periodEnd && (
              <span className="quota-reset">
                {' '}· resets {new Date(quota.periodEnd).toLocaleDateString()}
              </span>
            )}
            {quota.plan === 'free' && (
              <Link to="/billing" className="quota-link">View plans</Link>
            )}
          </div>
        )}
        {uploads.length === 0 ? (
          <label
            className={`dropzone ${isDragOver ? 'drag-over' : ''}`}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
          >
            <div className="drop-left">
              <div className="icon-image"></div>
              <span>Drag or paste image here</span>
            </div>
            <div className="drop-right">
              <div className="icon-upload"></div>
              <span>Upload</span>
            </div>
          </label>
        ) : (
          <div className="upload-grid">
            {uploads.map((upload, idx) => (
              <div
                key={upload.id}
                className={`upload-card ${upload.status}`}
                style={{ animationDelay: `${idx * 0.05}s` }}
              >
                <div className="upload-preview">
                  <img src={upload.previewUrl || upload.imageDataUrl} alt={upload.file?.name} />
                  <button
                    className="remove-btn"
                    onClick={() => handleRemove(upload.id)}
                    title="Remove"
                  >
                    ×
                  </button>
                </div>
                <div className="upload-info">
                  <div className="upload-filename" title={upload.file?.name}>
                    {upload.file?.name || 'Unknown'}
                  </div>
                  <div className="upload-status-row">
                    {upload.status === 'pending' && (
                      <button
                        className="slice-btn"
                        onClick={() => handleSliceClick(upload.id)}
                        title={upload.quotaExceeded ? upload.error : undefined}
                      >
                        {upload.quotaExceeded ? 'Quota reached' : 'SliceMe'}
                      </button>
                    )}
                    {upload.status === 'processing' && (
                      <div className="status processing">
                        <span className="spinner"></span>
                        <span className="timer">{formatTime(upload.elapsedSeconds)}</span>
                      </div>
                    )}
                    {upload.status === 'success' && (
                      <div className="success-actions">
                        <div className="status success">Done</div>
                        <button
                          className="view-editor-btn"
                          onClick={() => navigate(`/editor/${upload.taskId}`, {
                            state: {
                              imageDataUrl: upload.imageDataUrl,
                              filename: upload.file?.name || 'image.png',
                              result: upload.result
                            }
                          })}
                        >
                          View Editor
                        </button>
                      </div>
                    )}
                    {upload.status === 'error' && (
                      <div className="status error" title={upload.error}>
                        Failed
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}

            <label
              className={`upload-card add-more ${isDragOver ? 'drag-over' : ''}`}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
            >
              <div className="add-more-content">
                <div className="icon-upload"></div>
                <span>Add more</span>
              </div>
            </label>
          </div>
        )}

        

        <input
          ref={fileInputRef}
          className="file-input"
          type="file"
          accept="image/*"
          onChange={handleFileChange}
        />
      </main>
    </div>
  );
}