import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { songs } from './songs.js';
import { clamp, formatTime, nextIndex } from './playback.js';
import { filterPlaylist, getReleaseOptions } from './playlist-filter.js';
import { getShortcut } from './keyboard-shortcuts.js';
import { loadPreferences, savePreferences } from './preferences.js';
import { loadYouTube } from './youtube.js';
import { Control, Icon, Navigation, Thumbnail, Waveform } from './nature.jsx';
import './style.css';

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
  const releaseFilter = useRef(null);
  const queueList = useRef(null);
  const repeatMode = useRef(false);
  const [repeat, setRepeat] = useState(false);
  const [destination, setDestination] = useState('home');
  const [gridView, setGridView] = useState(false);
  const [playlistOpen, setPlaylistOpen] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);
  const [brightGlass, setBrightGlass] = useState(false);
  const [trackMenu, setTrackMenu] = useState(null);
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
              if (repeatMode.current) selectTrack(current.current);
              else move(1);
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

  function navigate(section) {
    setDestination(section);
    setMenuOpen(false);
    if (section === 'favorites' || section === 'playlist' || section === 'home') {
      setFavoritesOnly(section === 'favorites');
      setPlaylistOpen(true);
    }
    if (section === 'decades') {
      releaseFilter.current.focus();
      return;
    }
    const target = document.getElementById(section === 'favorites' ? 'playlist' : section);
    if (section === 'settings') {
      target.open = true;
      target.querySelector('summary').focus({ preventScroll: true });
    }
    target?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  function setShuffleMode(value) {
    shuffleMode.current = value;
    setShuffle(value);
  }

  function playQueue() {
    const next = takeNextQueuedTrack();
    if (next !== undefined) selectTrack(next);
  }

  return (
    <div className="shell" data-bright={brightGlass}>
      <header className="masthead">
        <div className="brand">
          <button className="control menu-toggle" type="button" aria-label="Menu" aria-expanded={menuOpen}
            aria-controls="sidebar" onClick={() => setMenuOpen(!menuOpen)}><Icon name="Menu" /></button>
          <span className="brand-mark"><Icon name="Music" /></span>
          <span>Jabardast Music Player</span>
        </div>
        <div className="playlist-filters">
          <label className="search-pill"><Icon name="Search" /><span className="visually-hidden">Search songs</span>
            <input type="search" placeholder="Search songs, artist, album..." value={query}
              onChange={event => { setQuery(event.target.value); setPlaylistOpen(true); }} />
          </label>
          <label className="year-pill"><span className="visually-hidden">Release year or decade</span>
            <select ref={releaseFilter} value={release}
              onChange={event => { setRelease(event.target.value); setPlaylistOpen(true); }}>
              <option value="">All Years</option>
              <optgroup label="Decades">
                {decades.map(decade => <option key={decade} value={`decade:${decade}`}>{decade}s</option>)}
              </optgroup>
              <optgroup label="Years">
                {years.map(year => <option key={year} value={`year:${year}`}>{year}</option>)}
              </optgroup>
            </select>
          </label>
        </div>
        <div className="header-actions">
          <Control name="Bright glass" icon="Sun" pressed={brightGlass} onClick={() => setBrightGlass(!brightGlass)} />
          <Control name="Play or pause current track" icon="Music" primary disabled={!ready} onClick={togglePlayback} />
        </div>
      </header>

      <main className="layout">
        <aside id="sidebar" className="panel sidebar" data-open={menuOpen}>
          <Navigation destination={destination} onNavigate={navigate} />
          <div className="ad-badge"><Icon name="Headphones" /><span>Ad Free<br />Music Player</span><Icon name="Leaf" /></div>
        </aside>
        <section id="home" className="panel deck" data-playing={playing} aria-label="Music player" aria-describedby="player-shortcuts">
          <p id="player-shortcuts" className="visually-hidden">
            Keyboard shortcuts: Space to play or pause, Left and Right arrows to seek five seconds,
            M to mute or unmute, N for next, and P for previous.
          </p>
          <div className="now-playing">
            <div className="art" aria-hidden="true"><div className="record" /></div>
            <div className="track-info">
              {song ? <>
                <button className="control now-favorite" type="button" aria-label="Favorite current track"
                  aria-pressed={favoriteIds.has(song.id)} onClick={() => toggleFavorite(song.id)}>
                  <Icon name="Favorite" filled={favoriteIds.has(song.id)} />
                </button>
                <h1>{song.title}</h1>
                <p>{song.artist}</p>
                <p className="album">{song.album} · {song.year}</p>
                <Waveform />
              </> : <h1>Playlist is empty</h1>}
            </div>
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
            <Control name="Shuffle" pressed={shuffle} onClick={() => setShuffleMode(!shuffle)} />
            <Control name="Previous" shortcut="P" disabled={!ready} onClick={() => move(-1)} />
            <Control name={playing ? 'Pause' : 'Play'} shortcut="Space" primary disabled={!ready} onClick={togglePlayback} />
            <Control name="Next" shortcut="N" disabled={!ready} onClick={() => move(1)} />
            <Control name="Repeat track" icon="Repeat" pressed={repeat} onClick={() => {
              repeatMode.current = !repeat;
              setRepeat(!repeat);
            }} />
          </div>
          <div className="volume">
            <Control name={muted ? 'Unmute' : 'Mute'} shortcut="M" disabled={!ready} onClick={toggleMute} />
            <div className="volume-pill">
              <input aria-label="Volume" type="range" min="0" max="100" disabled={!ready || !!trackError}
                value={muted ? 0 : volume} style={{ '--fill': (muted ? 0 : volume) + '%' }}
                onChange={event => changeVolume(Number(event.target.value))} />
              <output aria-label="Volume level">{muted ? '0%' : volume + '%'}</output>
            </div>
            <button type="button" className="control" aria-label="AirPlay help" popoverTarget="airplay-help"><Icon name="Cast" /></button>
            <div id="airplay-help" className="panel popover" popover="auto">
              <strong>AirPlay</strong>
              <p>To listen on another device, choose an AirPlay speaker from your system sound controls.</p>
            </div>
          </div>
          <details id="settings" className="settings" tabIndex={-1}>
            <summary>Playback settings</summary>
            <fieldset>
              <legend>Shuffle</legend>
              {[false, true].map(value => <label key={String(value)}>
                <input type="radio" name="shuffle" checked={shuffle === value} onChange={() => setShuffleMode(value)} />
                {value ? 'On' : 'Off'}
              </label>)}
            </fieldset>
            <div className="volume-steps">
              <Control name="Volume down" disabled={!ready} onClick={() => changeVolume(volumeValue.current - 10)} />
              <Control name="Volume up" disabled={!ready} onClick={() => changeVolume(volumeValue.current + 10)} />
            </div>
          </details>
          <div className="status" role="status">
            {connectionError || message || (!ready && song ? 'Connecting to YouTube…' : state === 3 ? 'Buffering…' : '')}
            {connectionError && <button type="button" onClick={() => {
              setConnectionError('');
              setReady(false);
              setAttempt(attempt + 1);
            }}>Retry</button>}
          </div>
        </section>

        <section id="playlist" className="panel playlist" aria-labelledby="playlist-title">
          <div className="playlist-head">
            <h2 id="playlist-title">Playlist</h2>
            <span aria-live="polite">({visibleTracks.length} {visibleTracks.length === 1 ? 'track' : 'tracks'})</span>
            <div className="view-toggle">
              <Control name="List view" icon="List" pressed={!gridView} onClick={() => setGridView(false)} />
              <Control name="Grid view" icon="Grid" pressed={gridView} onClick={() => setGridView(true)} />
            </div>
            <button className="control playlist-collapse" type="button" aria-label={playlistOpen ? 'Collapse playlist' : 'Expand playlist'}
              aria-expanded={playlistOpen} aria-controls="playlist-content" onClick={() => setPlaylistOpen(!playlistOpen)}>
              <Icon name={playlistOpen ? 'Up' : 'Down'} />
            </button>
          </div>
          <div id="playlist-content" className="playlist-content" data-open={playlistOpen}>
            <label className="favorites-filter">
              <input type="checkbox" checked={favoritesOnly} onChange={event => {
                setFavoritesOnly(event.target.checked);
                setDestination(event.target.checked ? 'favorites' : 'playlist');
              }} />
              Favorites Only
            </label>
            {visibleTracks.length ? <ol ref={playlistList} className={gridView ? 'track-list grid-view' : 'track-list'}>
              {visibleTracks.map(({ track, index: trackIndex }) => (
                <li className="playlist-row" key={track.id + "-" + trackIndex}>
                  <button className="song" type="button" disabled={!ready}
                    onClick={() => index === trackIndex && playing ? togglePlayback() : selectTrack(trackIndex)}
                    aria-label={`${index === trackIndex && playing ? 'Pause' : 'Play'}: ${track.title}`}
                    aria-describedby={`song-details-${trackIndex}`} aria-current={index === trackIndex ? 'true' : undefined}>
                    <span className="song-number">{String(trackIndex + 1).padStart(2, '0')}</span>
                    <Thumbnail index={trackIndex} />
                    <span className="song-details"><strong title={track.title}>{track.title}</strong>
                      <span id={`song-details-${trackIndex}`} title={`${track.artist} · ${track.album} · ${track.year}`}>{track.artist}</span>
                    </span>
                  </button>
                  <button className="song-action" type="button" aria-label={`Favorite: ${track.title}`}
                    title="Favorite" aria-pressed={favoriteIds.has(track.id)} onClick={() => toggleFavorite(track.id)}>
                    <Icon name="Favorite" filled={favoriteIds.has(track.id)} />
                  </button>
                  <div className="row-actions" onBlur={event => {
                    if (!event.currentTarget.contains(event.relatedTarget)) setTrackMenu(null);
                  }} onKeyDown={event => {
                    if (event.key === 'Escape') {
                      event.currentTarget.querySelector('button').focus();
                      setTrackMenu(null);
                    }
                  }}>
                    <button className="song-action" type="button" aria-label={`More actions: ${track.title}`}
                      aria-expanded={trackMenu === trackIndex} onClick={() => setTrackMenu(trackMenu === trackIndex ? null : trackIndex)}>
                      <Icon name="More" />
                    </button>
                    <button className="song-action enqueue" type="button" hidden={trackMenu !== trackIndex}
                      aria-label={`Play next: ${track.title}`} title="Play next" onClick={event => {
                        updateQueue([trackIndex, ...queued.current.filter(queuedIndex => queuedIndex !== trackIndex)]);
                        event.currentTarget.previousElementSibling.focus();
                        setTrackMenu(null);
                      }}><Icon name="Play next" /> Play next</button>
                  </div>
                </li>
              ))}
            </ol> : <div className="playlist-empty">
              <p>No songs found</p>
              {(query || release || favoritesOnly) && <button type="button" onClick={() => {
                setQuery('');
                setRelease('');
                setFavoritesOnly(false);
                setDestination('playlist');
              }}>Reset filters</button>}
            </div>}
          </div>
        </section>
      </main>

      <section id="queue" className="panel up-next" aria-labelledby="up-next-title">
        <Icon name="List" />
        <div className="queue-heading">
          <h2 id="up-next-title">Up Next</h2>
          <p>{upNext.length} {upNext.length === 1 ? 'song' : 'songs'} in queue</p>
        </div>
        <Control name="Play queue" icon="Play" disabled={!ready || !upNext.length} onClick={playQueue} />
        {upNext.length ? <ol ref={queueList}>{upNext.map(trackIndex => (
          <li key={trackIndex}>
            <Thumbnail index={trackIndex} />
            <div className="queue-track"><strong title={songs[trackIndex].title}>{songs[trackIndex].title}</strong>
              <p title={songs[trackIndex].artist}>{songs[trackIndex].artist}</p>
            </div>
            <button className="song-action" type="button" aria-label={`Remove from Up Next: ${songs[trackIndex].title}`}
              onClick={() => removeFromQueue(trackIndex)}><Icon name="Remove" /></button>
          </li>
        ))}</ol> : <p className="queue-empty">Queue is empty</p>}
        <Control name="Browse queue" icon="Chevron" disabled={upNext.length < 2} onClick={() => {
          const list = queueList.current;
          const atEnd = list.scrollLeft + list.clientWidth >= list.scrollWidth - 1;
          list.scrollTo({ left: atEnd ? 0 : list.scrollLeft + list.clientWidth, behavior: 'smooth' });
        }} />
      </section>

      <div className="mobile-dock">
        {song && <div className="mini-player">
          <Thumbnail index={index} />
          <div className="queue-track"><strong>{song.title}</strong><p>{song.artist}</p></div>
          <Control name={playing ? 'Pause mini player' : 'Play mini player'} icon={playing ? 'Pause' : 'Play'}
            primary disabled={!ready} onClick={togglePlayback} />
        </div>}
        <Navigation mobile destination={destination} onNavigate={navigate} />
      </div>
      <div className="youtube" ref={mount} aria-hidden="true" inert />
      {trackError && <UnavailableTrackDialog key={index} title={song.title} willSkip={trackError.willSkip} />}
    </div>
  );
}

createRoot(document.getElementById('root')).render(<App />);
