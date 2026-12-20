// Archived Dec 2026: replaced by the Projects page (src/pages/Projects.jsx).
// Not routed; kept for reference. /catalog now redirects to /projects.

import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import Sidebar from '../components/Sidebar';
import DeleteModal from '../components/DeleteModal';
import { useAuth } from '../hooks/useAuth';
import { fetchPredictions } from '../lib/api';
import { getItem as sessionGet } from '../lib/sessionStore';
import './Catalog.css';

export default function Catalog() {
  const [selectedTaskId, setSelectedTaskId] = useState(null);
  const [predictions, setPredictions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const userId = user?.id;

  useEffect(() => {
    if (authLoading) return;
    async function loadPredictions() {
      if (!userId) {
        setLoading(false);
        return;
      }
      try {
        const data = await fetchPredictions();
        const list = Array.isArray(data?.predictions) ? data.predictions : [];
        setPredictions(list);
      } catch (err) {
        if (err?.status === 401) {
          return;
        }
        console.warn('API fetch failed:', err.message);
        setError(err.message || 'Failed to fetch predictions');
      } finally {
        setLoading(false);
      }
    }
    loadPredictions();
  }, [authLoading, userId]);

  const handleCardClick = (taskId) => {
    setSelectedTaskId(selectedTaskId === taskId ? null : taskId);
  };

  const handleCardDoubleClick = async taskId => {
    if (!userId) {
      alert('Please sign in to open this project.');
      return;
    }
    const sessionData = await sessionGet(userId, taskId);
    if (sessionData) {
      navigate(`/editor/${taskId}`, {
        state: {
          imageDataUrl: sessionData.imageDataUrl,
          filename: sessionData.filename,
          result: sessionData.result
        }
      });
    } else {
      alert('Image not available in this session. Please upload again.');
    }
  };

  const handleTrashClick = () => {
    if (selectedTaskId) {
      setShowDeleteModal(true);
    }
  };

  const handleDeleteConfirm = () => {
    console.log('Delete task:', selectedTaskId);
    setPredictions(predictions.filter(p => p.task_id !== selectedTaskId));
    setSelectedTaskId(null);
    setShowDeleteModal(false);
  };

  const handleDeleteCancel = () => {
    setShowDeleteModal(false);
  };

  const selectedPrediction = predictions.find(p => p.task_id === selectedTaskId);

  const formatDate = (dateString) => {
    if (!dateString) return '';
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  };

  const getStatusLabel = (status) => {
    const labels = {
      pending: 'Pending',
      processing: 'Processing',
      completed: 'Done',
      failed: 'Failed'
    };
    return labels[status] || status;
  };

  if (loading) {
    return (
      <div className="catalog-page">
        <Sidebar showTrash={false} />
        <main>
          <div className="loading">Loading...</div>
        </main>
      </div>
    );
  }

  if (error) {
    return (
      <div className="catalog-page">
        <Sidebar showTrash={false} />
        <main>
          <div className="error-message">{error}</div>
        </main>
      </div>
    );
  }

  return (
    <div className="catalog-page">
      <Sidebar
        showTrash={true}
        trashEnabled={selectedTaskId !== null}
        onTrashClick={handleTrashClick}
      />

      <main>
        {predictions.length === 0 ? (
          <div className="empty-state">
            <p>No projects yet.</p>
            <button onClick={() => navigate('/upload')}>Upload an image</button>
          </div>
        ) : (
          <div className="card-grid">
            {predictions.map((prediction, idx) => (
              <div
                key={prediction.task_id}
                className={`card ${selectedTaskId === prediction.task_id ? 'selected' : ''} ${prediction.status}`}
                style={{ animationDelay: `${0.05 + idx * 0.05}s` }}
                onClick={() => handleCardClick(prediction.task_id)}
                onDoubleClick={() => handleCardDoubleClick(prediction.task_id)}
              >
                <div className="card-title">{prediction.original_filename}</div>
                <div className="card-date">{formatDate(prediction.created_at)}</div>
                <div className={`card-status ${prediction.status}`}>
                  {getStatusLabel(prediction.status)}
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      <DeleteModal
        visible={showDeleteModal}
        projectName={selectedPrediction?.original_filename || ''}
        onConfirm={handleDeleteConfirm}
        onCancel={handleDeleteCancel}
      />
    </div>
  );
}