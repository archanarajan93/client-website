import { useRef, useState } from 'react';
import { getPlayUrl } from '../lib/playback';

export default function FilmPlayer({ filmId, hasVideo, poster, title }) {
  const [state, setState] = useState({ status: 'idle', url: null, message: '' });
  const videoRef = useRef(null);
  const resumeAt = useRef(0);

  async function start() {
    setState({ status: 'loading', url: null, message: '' });
    try {
      const url = await getPlayUrl(filmId);
      setState({ status: 'playing', url, message: '' });
    } catch {
      setState({ status: 'idle', url: null, message: 'Could not load the video. Please try again.' });
    }
  }

  // The link expires after about an hour, so a failure mid-film means we need a fresh one.
  function onError() {
    resumeAt.current = videoRef.current?.currentTime || 0;
    setState({ status: 'idle', url: null, message: 'Playback stopped. Press play to continue.' });
  }

  function onLoadedMetadata(e) {
    if (resumeAt.current) {
      e.currentTarget.currentTime = resumeAt.current;
      resumeAt.current = 0;
    }
  }

  if (!hasVideo) return <div className="player"><p className="muted">Video coming soon.</p></div>;

  if (state.status === 'playing') {
    return (
      <div className="player">
        <video
          ref={videoRef}
          src={state.url}
          poster={poster || undefined}
          controls
          autoPlay
          playsInline
          preload="metadata"
          controlsList="nodownload noremoteplayback"
          disablePictureInPicture
          disableRemotePlayback
          onContextMenu={(e) => e.preventDefault()}
          onError={onError}
          onLoadedMetadata={onLoadedMetadata}
        />
      </div>
    );
  }

  return (
    <div className="player">
      {poster && <img className="player-poster" src={poster} alt="" />}
      <button className="play-btn" onClick={start} disabled={state.status === 'loading'} aria-label={`Play ${title}`}>
        {state.status === 'loading' ? <span className="spinner" /> : <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>}
      </button>
      {state.message && <p className="player-msg">{state.message}</p>}
    </div>
  );
}
