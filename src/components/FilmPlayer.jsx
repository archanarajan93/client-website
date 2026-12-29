import { useEffect, useRef, useState } from 'react';
import { getPlayUrl } from '../lib/playback';

const fullscreenElement = () => document.fullscreenElement || document.webkitFullscreenElement;

export default function FilmPlayer({ filmId, hasVideo, title, poster }) {
  const [state, setState] = useState({ status: 'idle', url: null, message: '' });
  const [isFullscreen, setIsFullscreen] = useState(false);
  const videoRef = useRef(null);
  const resumeAt = useRef(0);
  const nativeFullscreenFallback = useRef(false);

  useEffect(() => {
    const onChange = () => setIsFullscreen(fullscreenElement() === videoRef.current);
    document.addEventListener('fullscreenchange', onChange);
    document.addEventListener('webkitfullscreenchange', onChange);
    return () => {
      document.removeEventListener('fullscreenchange', onChange);
      document.removeEventListener('webkitfullscreenchange', onChange);
    };
  }, []);

  // iPhone's own fullscreen player pauses the film when it closes; keep it playing inline.
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return undefined;
    const resume = () => video.play().catch(() => {});
    video.addEventListener('webkitendfullscreen', resume);
    return () => video.removeEventListener('webkitendfullscreen', resume);
  }, [hasVideo]);

  // The video is fullscreened itself, so its native controls (fullscreen button, Esc, phone gestures) handle exit.
  // This has to run straight from the click, because browsers only allow fullscreen from a user gesture.
  function enterFullscreen() {
    const video = videoRef.current;
    const request = video?.requestFullscreen || video?.webkitRequestFullscreen;
    if (!request) {
      nativeFullscreenFallback.current = true; // iPhone Safari only allows its own player, once the film has loaded
      return;
    }
    if (fullscreenElement()) return;
    try {
      Promise.resolve(request.call(video)).catch(() => {});
    } catch {
      // Fullscreen is a nicety; the film still plays inline without it.
    }
  }

  function exitFullscreen() {
    const exit = document.exitFullscreen || document.webkitExitFullscreen;
    if (exit && fullscreenElement()) exit.call(document);
  }

  async function start() {
    enterFullscreen();
    setState({ status: 'loading', url: null, message: '' });
    try {
      const url = await getPlayUrl(filmId);
      setState({ status: 'playing', url, message: '' });
    } catch {
      exitFullscreen();
      setState({ status: 'idle', url: null, message: 'Could not load the video. Please try again.' });
    }
  }

  // The link expires after about an hour, so a failure mid-film means we need a fresh one.
  // Leave fullscreen so the play button underneath is reachable again.
  function onError() {
    resumeAt.current = videoRef.current?.currentTime || 0;
    exitFullscreen();
    setState({ status: 'idle', url: null, message: 'Playback stopped. Press play to continue.' });
  }

  function onLoadedMetadata(e) {
    const video = e.currentTarget;
    if (resumeAt.current) {
      video.currentTime = resumeAt.current;
      resumeAt.current = 0;
    }
    // The visitor pressed play, so start right away. If the browser still blocks it, the controls are there.
    video.play().catch(() => {});
    if (nativeFullscreenFallback.current) {
      nativeFullscreenFallback.current = false;
      try {
        video.webkitEnterFullscreen?.();
      } catch {
        // Not allowed here; the film just plays inline.
      }
    }
  }

  if (!hasVideo) return <div className="player"><p className="muted">Video coming soon.</p></div>;

  const playing = state.status === 'playing';

  return (
    <div className="player" style={{ '--poster': poster ? `url("${poster}")` : 'none' }}>
      <video
        ref={videoRef}
        className={playing || isFullscreen ? 'is-live' : undefined}
        src={state.url || undefined}
        poster={poster || undefined}
        controls={playing}
        autoPlay
        playsInline
        preload="metadata"
        controlsList="nodownload noremoteplayback"
        disablePictureInPicture
        disableRemotePlayback
        onContextMenu={(e) => e.preventDefault()}
        onError={state.url ? onError : undefined}
        onLoadedMetadata={onLoadedMetadata}
      />
      {!playing && (
        <>
          <div className="player-bg" aria-hidden="true" />
          <button className="play-btn" onClick={start} disabled={state.status === 'loading'} aria-label={`Play ${title}`}>
            {state.status === 'loading' ? <span className="spinner" /> : <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>}
          </button>
          {state.message && <p className="player-msg">{state.message}</p>}
        </>
      )}
    </div>
  );
}
