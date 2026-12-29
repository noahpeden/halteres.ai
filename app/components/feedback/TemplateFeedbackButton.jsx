'use client';

import { useEffect, useState } from 'react';

/**
 * Simple thumbs up/down feedback button for workout templates
 * Shows aggregated stats and allows users to provide feedback with optional notes
 */
export default function TemplateFeedbackButton(props) {
  return <WorkoutFeedback key={props.workoutId} {...props} />;
}

function WorkoutFeedback({
  workoutId,
  gymId = null,
  showStats = true,
  size = 'sm', // 'sm', 'md', 'lg'
  className = '',
}) {
  const [userFeedback, setUserFeedback] = useState(null);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(false);
  const [showNotesModal, setShowNotesModal] = useState(false);
  const [pendingRating, setPendingRating] = useState(null);
  const [notes, setNotes] = useState('');

  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    async function fetchFeedback() {
      setReady(false);
      setUserFeedback(null);
      setNotes('');
      setStats(null);
      setError('');
      try {
        const response = await fetch(
          `/api/workout-feedback/template?workoutId=${encodeURIComponent(workoutId)}`,
          { cache: attempt ? 'reload' : 'no-store' }
        );
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (!active) return;
        setUserFeedback(data.userFeedback ?? null);
        setNotes(data.userFeedback?.notes ?? '');
        setStats(data.stats);
        setReady(true);
      } catch {
        if (active) setError('Could not load feedback.');
      }
    }
    fetchFeedback();
    return () => {
      active = false;
    };
  }, [workoutId, attempt]);

  const handleFeedback = async (rating) => {
    // If clicking the same rating, open notes modal to edit
    if (userFeedback?.rating === rating) {
      openNotesModal(rating);
      return;
    }

    // If changing rating, just submit directly
    await submitFeedback(rating, userFeedback?.notes ?? '');
  };

  const submitFeedback = async (rating, feedbackNotes = '') => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/workout-feedback/template', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workoutId,
          rating,
          notes: feedbackNotes || null,
          gymId,
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) throw new Error();
      setUserFeedback(data.feedback);
      setStats(data.stats);
      setShowNotesModal(false);
      setNotes(data.feedback.notes ?? '');
      if (data.stats.total === null) setError('Feedback saved. Counts unavailable.');
    } catch {
      setError('Could not confirm save. Try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleNotesSubmit = () => {
    submitFeedback(pendingRating, notes);
  };

  const openNotesModal = (rating) => {
    if (!ready || loading) return;
    setNotes(userFeedback?.notes ?? '');
    setPendingRating(rating);
    setShowNotesModal(true);
  };

  const sizeClasses = {
    sm: 'btn-sm text-lg',
    md: 'btn-md text-xl',
    lg: 'btn-lg text-2xl',
  };

  const statsSizeClasses = {
    sm: 'text-xs',
    md: 'text-sm',
    lg: 'text-base',
  };

  return (
    <>
      <div className={`flex items-center gap-1 ${className}`}>
        {/* Thumbs Up */}
        <button
          type="button"
          onClick={() => handleFeedback('thumbs_up')}
          onContextMenu={(e) => {
            e.preventDefault();
            openNotesModal('thumbs_up');
          }}
          className={`btn btn-ghost ${sizeClasses[size]} ${
            userFeedback?.rating === 'thumbs_up'
              ? 'text-success bg-success/10'
              : 'text-base-content/50 hover:text-success'
          }`}
          disabled={!ready || loading}
          title="Rate positively (right-click to add notes)"
        >
          {loading ? <span className="loading loading-spinner loading-xs"></span> : <span>👍</span>}
        </button>

        {/* Stats */}
        {showStats && stats && stats.total > 0 && (
          <span
            className={`${statsSizeClasses[size]} text-base-content/60 min-w-[3rem] text-center`}
          >
            {stats.thumbs_up > 0 && <span className="text-success">{stats.thumbs_up}</span>}
            {stats.thumbs_up > 0 && stats.thumbs_down > 0 && ' / '}
            {stats.thumbs_down > 0 && <span className="text-error">{stats.thumbs_down}</span>}
          </span>
        )}

        {/* Thumbs Down */}
        <button
          type="button"
          onClick={() => handleFeedback('thumbs_down')}
          onContextMenu={(e) => {
            e.preventDefault();
            openNotesModal('thumbs_down');
          }}
          className={`btn btn-ghost ${sizeClasses[size]} ${
            userFeedback?.rating === 'thumbs_down'
              ? 'text-error bg-error/10'
              : 'text-base-content/50 hover:text-error'
          }`}
          disabled={!ready || loading}
          title="Rate negatively (right-click to add notes)"
        >
          {loading ? <span className="loading loading-spinner loading-xs"></span> : <span>👎</span>}
        </button>
      </div>

      {error && !showNotesModal && (
        <span role="alert">
          {error}{' '}
          <button
            type="button"
            className="link"
            disabled={loading}
            onClick={() => setAttempt((value) => value + 1)}
          >
            Reload
          </button>
        </span>
      )}

      {/* Notes Modal */}
      <dialog
        className={`modal ${showNotesModal ? 'modal-open' : ''}`}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setShowNotesModal(false);
        }}
        onClick={(e) => {
          if (e.target === e.currentTarget) setShowNotesModal(false);
        }}
      >
        <div className="modal-box">
          <h3 className="font-bold text-lg mb-4">
            {pendingRating === 'thumbs_up' ? '👍' : '👎'} Add Feedback Notes
          </h3>
          <p className="text-sm text-base-content/70 mb-4">
            Share why you {pendingRating === 'thumbs_up' ? 'liked' : "didn't like"} this workout.
            This helps improve future program generation.
          </p>
          <textarea
            className="textarea textarea-bordered w-full h-24"
            placeholder={
              pendingRating === 'thumbs_up'
                ? 'What made this workout effective? (optional)'
                : 'What could be improved? (optional)'
            }
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
          {error && <p role="alert">{error}</p>}
          <div className="modal-action">
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setShowNotesModal(false)}
            >
              Cancel
            </button>
            <button
              type="button"
              className={`btn ${pendingRating === 'thumbs_up' ? 'btn-success' : 'btn-error'}`}
              onClick={handleNotesSubmit}
              disabled={!ready || loading}
            >
              {loading ? <span className="loading loading-spinner loading-sm"></span> : 'Submit'}
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
