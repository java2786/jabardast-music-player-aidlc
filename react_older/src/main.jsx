import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { songs } from './songs.js';
import { clamp, formatTime, nextIndex } from './playback.js';
import { filterPlaylist, getReleaseOptions } from './playlist-filter.js';
import { getShortcut } from './keyboard-shortcuts.js';
import { loadPreferences, savePreferences } from './preferences.js';
import { loadYouTube } from './youtube.js';
import './style.css';

const symbols = {
  Play: 'M8 5v14l11-7z',
  Pause: 'M8 5v14M16 5v14',
  Previous: 'M5 5v14m14-14L8 12l11 7z',
  Next: 'M19 5v14M5 5l11 7-11 7z',
  Mute: 'M3 9h4l5-4v14l-5-4H3zm13 0a4 4 0 0 1 0 6m2-9a8 8 0 0 1 0 12',
  Unmute: 'M3 9h4l5-4v14l-5-4H3zm13 0 5 6m0-6-5 6',
  'Volume down': 'M5 12h14',
  'Volume up': 'M5 12h14m-7-7v14',
  Favorite: 'M12 21 4.8 14a5 5 0 0 1 7.2-7 5 5 0 0 1 7.2 7z',
  'Play next': 'M4 6h13M4 11h13M4 16h7m6-3v8m-4-4h8',
  Remove: 'm6 6 12 12M18 6 6 18',
};

function Icon({ name, filled = false }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill={name === 'Play' || filled ? 'currentColor' : 'none'}
    stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d={symbols[name]} />
  </svg>;
}

function Control({ name, onClick, disabled, primary, shortcut }) {
  return <button type="button" className={primary ? 'control primary' : 'control'} aria-label={name}
    title={name} aria-keyshortcuts={shortcut} disabled={disabled} onClick={onClick}><Icon name={name} /></button>;
}

function UnavailableTrackDialog({ title, willSkip }) {
  const dialog = useRef(null);

  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);

  return (
    <dialog className="track-alert" ref={dialog} aria-labelledby="track-alert-title"
      aria-describedby="track-alert-description" onCancel={event => event.preventDefault()}>
      <h2 id="track-alert-title">Song unavailable</h2>
      <p id="track-alert-description">
        <strong>{title}</strong> is unavailable on YouTube. {willSkip
          ? 'The player will skip to another song in 5 seconds.'
          : 'No songs could be played. Playback has stopped.'}
      </p>
    </dialog>
  );
}

function App() {
  const [saved] = useState(loadPreferences);
  const startIndex = Math.max(0, songs.findIndex(track => track.id === saved.lastPlayedId));
  const mount = useRef(null);
  const playlistList = useRef(null);
  const player = useRef(null);
  const current = useRef(startIndex);
  const queued = useRef([]);
  const shuffleMode = useRef(false);
  const skipTimer = useRef(null);
  const failedTracks = useRef(new Set());
  const volumeValue = useRef(saved.volume);
  const mutedValue = useRef(saved.volume === 0);
  const [index, setIndex] = useState(startIndex);
  const [favorites, setFavorites] = useState(saved.favorites);
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [upNext, setUpNext] = useState([]);
  const [lastPlayedId, setLastPlayedId] = useState(saved.lastPlayedId);
  const [query, setQuery] = useState('');
  const [release, setRelease] = useState('');
  const [shuffle, setShuffle] = useState(false);
  const [ready, setReady] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [connectionError, setConnectionError] = useState('');
  const [message, setMessage] = useState('');
  const [trackError, setTrackError] = useState(null);
  const [state, setState] = useState(-1);
  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(saved.volume);
  const [muted, setMuted] = useState(saved.volume === 0);
  const song = songs[index];
  const playing = state === 1;
  const favoriteIds = new Set(favorites);
  const visibleTracks = filterPlaylist(songs, query, release)
    .filter(({ track }) => !favoritesOnly || favoriteIds.has(track.id));
  const { years, decades } = getReleaseOptions(songs);

  useEffect(() => {
    if (playlistList.current) playlistList.current.scrollTop = 0;
  }, [query, release, favoritesOnly]);

  useEffect(() => {
    savePreferences({ favorites, volume, lastPlayedId });
  }, [favorites, volume, lastPlayedId]);

  function toggleFavorite(id) {
    setFavorites(ids => ids.includes(id) ? ids.filter(favorite => favorite !== id) : [...ids, id]);
  }

  function updateQueue(next) {
    queued.current = next;
    setUpNext(next);
  }

  function removeFromQueue(target) {
    updateQueue(queued.current.filter(trackIndex => trackIndex !== target));
  }

  function takeNextQueuedTrack() {
    const next = queued.current.find(trackIndex => !failedTracks.current.has(trackIndex));
    if (next !== undefined) removeFromQueue(next);
    return next;
  }

  function selectTrack(target, recovering = false) {
    current.current = target;
    clearTimeout(skipTimer.current);
    skipTimer.current = null;
    if (!recovering) failedTracks.current.clear();
    setTrackError(null);
    setIndex(target);
    setMessage('');
    setPosition(0);
    setDuration(0);
    setState(3);
    player.current.loadVideoById(songs[target].id);
  }

  function move(direction) {
    const next = direction === 1 ? takeNextQueuedTrack() : undefined;
    selectTrack(next ?? nextIndex(current.current, songs.length, direction, shuffleMode.current));
  }

  useEffect(() => {
    if (!songs.length) return;
    let disposed = false;
    let instance;
    let timer;
    const host = mount.current;
    const target = document.createElement('div');
    host.append(target);

    const connectionTimeout = setTimeout(() => {
      if (!player.current && !disposed) setConnectionError('YouTube took too long to respond.');
    }, 20000);

    function syncTimeline() {
      const duration = clamp(instance.getDuration(), Number.MAX_SAFE_INTEGER);
      setDuration(duration);
      setPosition(clamp(instance.getCurrentTime(), duration));
    }

    loadYouTube().then(() => {
      if (disposed) return;
      instance = new window.YT.Player(target, {
        width: 480,
        height: 270,
        videoId: songs[current.current].id,
        playerVars: { autoplay: 0, playsinline: 1, origin: window.location.origin },
        events: {
          onReady({ target: api }) {
            if (disposed || player.current) return;
            clearTimeout(connectionTimeout);
            player.current = api;
            api.setVolume(volumeValue.current);
            if (mutedValue.current) api.mute();
            setConnectionError('');
            setReady(true);
            timer = setInterval(() => {
              if (failedTracks.current.size < songs.length && skipTimer.current === null && api.getPlayerState() === 1) syncTimeline();
            }, 250);
          },
          onStateChange({ data }) {
            if (disposed || !player.current || skipTimer.current !== null || failedTracks.current.size === songs.length) return;
            setState(data);
            if (data === 0) {
              move(1);
            } else if (data === 1 || data === 2 || data === 5) {
              if (data === 1) {
                failedTracks.current.clear();
                setLastPlayedId(songs[current.current].id);
                setMessage('');
              }
              syncTimeline();
            }
          },
          onError() {
            const failed = failedTracks.current;
            if (disposed || !player.current || skipTimer.current !== null || failed.has(current.current)) return;
            failed.add(current.current);
            if (queued.current.includes(current.current)) removeFromQueue(current.current);
            const remaining = songs.map((_, index) => index).filter(index => !failed.has(index));
            const willSkip = remaining.length > 0;
            setTrackError({ willSkip });
            skipTimer.current = setTimeout(() => {
              if (!willSkip) {
                skipTimer.current = null;
                setTrackError(null);
                setMessage('No songs could be played. Press Play to retry.');
                return;
              }
              const next = takeNextQueuedTrack() ?? (shuffleMode.current
                ? remaining[Math.floor(Math.random() * remaining.length)]
                : (remaining.find(index => index > current.current) ?? remaining[0]));
              selectTrack(next, true);
            }, 5000);
            setMessage('');
            setState(-1);
            setPosition(0);
            setDuration(0);
          },
          onAutoplayBlocked() {
            if (disposed || skipTimer.current !== null || failedTracks.current.size === songs.length) return;
            setState(-1);
            setMessage('Playback was blocked. Press Play to start this track.');
          },
        },
      });
      instance.getIframe().tabIndex = -1;
    }).catch(error => {
      clearTimeout(connectionTimeout);
      if (!disposed) setConnectionError(error.message);
    });

    return () => {
      disposed = true;
      clearTimeout(connectionTimeout);
      clearInterval(timer);
      clearTimeout(skipTimer.current);
      skipTimer.current = null;
      player.current = null;
      instance?.destroy();
      target.remove();
    };
  }, [attempt]);

  function togglePlayback() {
    if (failedTracks.current.has(current.current)) {
      selectTrack(current.current);
      return;
    }
    setMessage('');
    if (playing) player.current.pauseVideo();
    else player.current.playVideo();
  }

  function changeVolume(value) {
    const level = clamp(value, 100);
    volumeValue.current = level;
    const silence = level === 0;
    mutedValue.current = silence;
    player.current.setVolume(level);
    if (silence) player.current.mute();
    else player.current.unMute();
    setVolume(level);
    setMuted(silence);
  }

  function toggleMute() {
    if (volumeValue.current === 0) {
      changeVolume(10);
      return;
    }
    const silence = !mutedValue.current;
    if (silence) player.current.mute();
    else player.current.unMute();
    mutedValue.current = silence;
    setMuted(silence);
  }

  function seekTo(value) {
    const target = clamp(value, duration);
    player.current.seekTo(target, true);
    setPosition(target);
  }

  useEffect(() => {
    function onKeyDown(event) {
      if (!ready || !player.current || skipTimer.current !== null) return;
      const action = getShortcut(event);
      if (!action) return;
      const seeking = action === 'seekBackward' || action === 'seekForward';
      if (seeking && !duration) return;

      event.preventDefault();
      if (event.repeat && !seeking) return;
      switch (action) {
        case 'playback': togglePlayback(); break;
        case 'mute': toggleMute(); break;
        case 'next': move(1); break;
        case 'previous': move(-1); break;
        case 'seekBackward': seekTo(player.current.getCurrentTime() - 5); break;
        case 'seekForward': seekTo(player.current.getCurrentTime() + 5); break;
      }
    }

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  return (
    <div className="shell">
      <header className="masthead"><span className="brand-mark" aria-hidden="true">♫</span> Jabardast Music</header>
      <main className="layout">
        <section className="panel deck" aria-label="Music player" aria-describedby="player-shortcuts">
          <p id="player-shortcuts" className="visually-hidden">
            Keyboard shortcuts: Space to play or pause, Left and Right arrows to seek five seconds,
            M to mute or unmute, N for next, and P for previous.
          </p>
          <div className={playing ? 'art playing' : 'art'} aria-hidden="true">
            <div className="record"><div className="record-label"><span>♫</span></div></div>
            <div className="equalizer"><i /><i /><i /><i /><i /></div>
          </div>
          <div className="track-info">
            {song ? <>
              <p className="eyebrow">{playing ? 'Now playing' : 'Now selected'}</p>
              <h1>{song.title}</h1>
              <p>{song.artist}</p>
              <p className="album">{song.album} · {song.year}</p>
            </> : <h1>Playlist is empty</h1>}
          </div>
          <div className="timeline">
            <input aria-label="Playback position" type="range" min="0" max={duration || 1} step="any"
              disabled={!ready || !duration} value={position} style={{ '--fill': (duration ? position / duration * 100 : 0) + '%' }}
              aria-valuetext={formatTime(position) + ' of ' + formatTime(duration)}
              aria-keyshortcuts="ArrowLeft ArrowRight"
              onChange={event => seekTo(Number(event.target.value))} />
            <div className="times"><span>{formatTime(position)}</span><span>{formatTime(duration)}</span></div>
          </div>
          <div className="transport">
            <Control name="Previous" shortcut="P" disabled={!ready} onClick={() => move(-1)} />
            <Control name={playing ? 'Pause' : 'Play'} shortcut="Space" primary disabled={!ready} onClick={togglePlayback} />
            <Control name="Next" shortcut="N" disabled={!ready} onClick={() => move(1)} />
          </div>
          <div className="settings">
            <fieldset>
              <legend>Shuffle</legend>
              <div className="segments">{[false, true].map(value =>
                <label key={String(value)}><input type="radio" name="shuffle" checked={shuffle === value}
                  onChange={() => { shuffleMode.current = value; setShuffle(value); }} />
                  <span>{value ? 'On' : 'Off'}</span></label>
              )}</div>
            </fieldset>
            <fieldset>
              <legend>Volume</legend>
              <div className="volume">
                <Control name={muted ? 'Unmute' : 'Mute'} shortcut="M" disabled={!ready} onClick={toggleMute} />
                <Control name="Volume down" disabled={!ready} onClick={() => changeVolume(volumeValue.current - 10)} />
                <output aria-label="Volume level">{muted ? '0%' : volume + '%'}</output>
                <Control name="Volume up" disabled={!ready} onClick={() => changeVolume(volumeValue.current + 10)} />
              </div>
            </fieldset>
          </div>
          <div className="status" role="status">
            {connectionError || message || (!ready && song ? 'Connecting to YouTube…' : state === 3 ? 'Buffering…' : '')}
            {connectionError && <button type="button" onClick={() => {
              setConnectionError('');
              setReady(false);
              setAttempt(attempt + 1);
            }}>Retry</button>}
          </div>
          <section className="up-next" aria-labelledby="up-next-title">
            <h2 id="up-next-title">Up Next</h2>
            {upNext.length ? <ol>{upNext.map(trackIndex => (
              <li key={trackIndex}>
                <span>{songs[trackIndex].title}</span>
                <button className="song-action" type="button" aria-label={`Remove from Up Next: ${songs[trackIndex].title}`}
                  onClick={() => removeFromQueue(trackIndex)}><Icon name="Remove" /></button>
              </li>
            ))}</ol> : <p>Queue is empty</p>}
          </section>
        </section>
        <section className="panel playlist" aria-labelledby="playlist-title">
          <div className="playlist-head">
            <h2 id="playlist-title">Playlist</h2>
            <span aria-live="polite">{visibleTracks.length} {visibleTracks.length === 1 ? 'track' : 'tracks'}</span>
          </div>
          <div className="playlist-filters">
            <label>Search songs
              <input type="search" placeholder="Title, artist, or album" value={query}
                onChange={event => setQuery(event.target.value)} />
            </label>
            <label>Release year or decade
              <select value={release} onChange={event => setRelease(event.target.value)}>
                <option value="">All years</option>
                <optgroup label="Decades">
                  {decades.map(decade => <option key={decade} value={`decade:${decade}`}>{decade}s</option>)}
                </optgroup>
                <optgroup label="Years">
                  {years.map(year => <option key={year} value={`year:${year}`}>{year}</option>)}
                </optgroup>
              </select>
            </label>
          </div>
          <label className="favorites-filter">
            <input type="checkbox" checked={favoritesOnly} onChange={event => setFavoritesOnly(event.target.checked)} />
            Favorites Only
          </label>
          {visibleTracks.length ? <ol ref={playlistList}>{visibleTracks.map(({ track, index: trackIndex }) => (
            <li className="playlist-row" key={track.id + '-' + trackIndex}>
              <button className="song" type="button" disabled={!ready} onClick={() => index === trackIndex && playing ? togglePlayback() : selectTrack(trackIndex)}
                aria-label={`${index === trackIndex && playing ? 'Pause' : 'Play'}: ${track.title}`}
                aria-describedby={`song-details-${trackIndex}`}
                aria-current={index === trackIndex ? 'true' : undefined}>
                <span className="song-number">{String(trackIndex + 1).padStart(2, '0')}</span>
                <span className="song-details"><strong title={track.title}>{track.title}</strong><span id={`song-details-${trackIndex}`} title={track.artist + ' · ' + track.album}>{track.artist} · {track.album}</span></span>
                <span className="song-year">{track.year}</span>
                <Icon name={index === trackIndex && playing ? 'Pause' : 'Play'} />
              </button>
              <button className="song-action" type="button" aria-label={`Favorite: ${track.title}`}
                title="Favorite" aria-pressed={favoriteIds.has(track.id)} onClick={() => toggleFavorite(track.id)}>
                <Icon name="Favorite" filled={favoriteIds.has(track.id)} />
              </button>
              <button className="song-action" type="button" aria-label={`Play next: ${track.title}`} title="Play next"
                onClick={() => updateQueue([trackIndex, ...queued.current.filter(queuedIndex => queuedIndex !== trackIndex)])}>
                <Icon name="Play next" />
              </button>
            </li>
          ))}</ol> : (
            <div className="playlist-empty">
              <p>No songs found</p>
              {(query || release || favoritesOnly) && <button type="button" onClick={() => {
                setQuery('');
                setRelease('');
                setFavoritesOnly(false);
              }}>Reset filters</button>}
            </div>
          )}
        </section>
      </main>
      <div className="youtube" ref={mount} aria-hidden="true" inert />
      {trackError && <UnavailableTrackDialog key={index} title={song.title} willSkip={trackError.willSkip} />}
    </div>
  );
}

createRoot(document.getElementById('root')).render(<App />);
