import React from 'react';
import lily from './art/lily.jpg';
import leaf from './art/leaf.jpg';
import pink from './art/pink.jpg';
import meadow from './art/meadow.jpg';
import maple from './art/maple.jpg';
import white from './art/white.jpg';

const symbols = {
  Sun: 'M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l2 2m10 10 2 2M19 5l-2 2M7 17l-2 2',
  List: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  Grid: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  Repeat: 'm17 2 4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4m14-1v2a3 3 0 0 1-3 3H3',
  Cast: 'M5 17H3V4h18v13h-2m-7-4 6 8H6z',
  More: 'M5 12h1m5.5 0h1m5.5 0h1',
  Menu: 'M4 6h16M4 12h16M4 18h16',
  Leaf: 'M3 20c0-10 7-16 18-17-1 11-6 18-15 16M3 21 16 8',
  Chevron: 'm9 5 7 7-7 7',
  Down: 'm5 9 7 7 7-7',
  Up: 'm5 15 7-7 7 7',
  Play: 'M8 5.5 19 12 8 18.5z',
  Pause: 'M8 5.5v13M16 5.5v13',
  Previous: 'M5 6v12m13-12-9 6 9 6z',
  Next: 'M19 6v12M6 6l9 6-9 6z',
  Mute: 'M3 9h4l5-4v14l-5-4H3zm13 0a4 4 0 0 1 0 6m2-9a8 8 0 0 1 0 12',
  Unmute: 'M3 9h4l5-4v14l-5-4H3zm13 0 5 6m0-6-5 6',
  'Volume down': 'M5 12h14',
  'Volume up': 'M5 12h14m-7-7v14',
  Favorite: 'M12 21 4.8 14a5 5 0 0 1 7.2-7 5 5 0 0 1 7.2 7z',
  'Play next': 'M4 6h13M4 11h13M4 16h7m6-3v8m-4-4h8',
  Remove: 'm6 6 12 12M18 6 6 18',
  Music: 'M9 18V5l11-2v13M9 17c-2-2-7-1-7 2s7 3 7-2Zm11-2c-2-2-7-1-7 2s7 3 7-2Z',
  Home: 'm3 10 9-7 9 7m-2-1v12h-5v-7h-4v7H5V9',
  Playlist: 'M3 5h12M3 10h9m-9 5h7m10 2V8l-5 1m5 8a3 2 0 1 0 0 .1',
  Decades: 'M4 6h16v15H4zM8 3v5m8-5v5M4 11h16m-11 4h1m4 0h1',
  Settings: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm-2-5h4l1 3 3 1 3 3v4l-3 2-1 3-3 2h-4l-2-3-3-1-2-3v-4l3-2 1-3z',
  Shuffle: 'M3 6h2c6 0 8 12 14 12h2m-4-4 4 4-4 4M3 18h2c2 0 3-1 4-3m5-6c1-2 3-3 5-3h2m-4-4 4 4-4 4',
  Search: 'M16 10a6 6 0 1 1-12 0 6 6 0 0 1 12 0Zm-2 5 6 6',
  Headphones: 'M3 15v-3a9 9 0 0 1 18 0v3m-18-1h4v7H3zm14 0h4v7h-4z',
};

export function Icon({ name, filled = false }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill={name === 'Play' || filled ? 'currentColor' : 'none'}
    stroke="currentColor" strokeWidth={name === 'More' ? 2.5 : 1.8} strokeLinecap="round" strokeLinejoin="round">
    <path d={symbols[name]} />
  </svg>;
}

export function Control({ name, onClick, disabled, primary, shortcut, pressed, icon = name }) {
  return <button type="button" className={primary ? 'control primary' : 'control'} aria-label={name}
    title={name} aria-keyshortcuts={shortcut} aria-pressed={pressed} disabled={disabled} onClick={onClick}>
    <Icon name={icon} />
  </button>;
}

const destinations = [
  ['home', 'Home', 'Home'],
  ['playlist', 'Playlist', 'Playlist'],
  ['favorites', 'Favourites', 'Favorite'],
  ['queue', 'Up Next', 'Play next'],
  ['decades', 'Decades', 'Decades'],
  ['settings', 'Settings', 'Settings'],
];

export function Navigation({ destination, onNavigate, mobile = false }) {
  return <nav className="sidebar-nav" aria-label={mobile ? "Mobile navigation" : "Music library"}>
    {destinations.filter(([id]) => !mobile || id !== "decades").map(([id, label, icon]) => (
      <button key={id} type="button"
        aria-current={id === destination ? 'true' : undefined} onClick={() => onNavigate(id)}>
        <Icon name={icon} /><span>{label}</span>
      </button>
    ))}
  </nav>;
}

const thumbnails = [lily, leaf, pink, meadow, maple, white];

export function Thumbnail({ index }) {
  return <img className="thumbnail" alt="" src={thumbnails[index % thumbnails.length]} />;
}

const waveform = [8, 17, 25, 44, 31, 21, 34, 27, 58, 44, 81, 64, 38, 29, 27, 34, 47, 29, 21, 40, 65, 84, 59, 41, 55, 29, 17, 24, 32, 47, 31, 24, 17, 10, 6];

export function Waveform() {
  return <div className="equalizer" aria-hidden="true">{waveform.map((height, index) =>
    <i key={index} style={{ '--bar-height': height + '%' }} />
  )}</div>;
}
