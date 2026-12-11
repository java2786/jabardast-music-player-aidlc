import React, { useEffect, useRef, useState } from 'react';

export default function ReleaseFilter({ value, onChange, years, decades }) {
  const [open, setOpen] = useState(false);
  const field = useRef(null);
  const trigger = useRef(null);
  const selected = useRef(null);
  const label = value ? value.split(':')[1] + (value.startsWith('decade:') ? 's' : '') : 'All years';

  useEffect(() => {
    if (!open) return;
    selected.current?.focus();
    function dismiss(event) {
      if (!field.current?.contains(event.target)) setOpen(false);
    }
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, [open]);

  function close() {
    setOpen(false);
    trigger.current.focus();
  }

  function handleKeys(event) {
    if (!open) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
      return;
    }

    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    const options = [...field.current.querySelectorAll('.release-options button')];
    const current = options.indexOf(document.activeElement);
    const next = {
      ArrowDown: Math.min(current + 1, options.length - 1),
      ArrowUp: Math.max(current - 1, 0),
      Home: 0,
      End: options.length - 1,
    };
    event.preventDefault();
    options[next[event.key]].focus();
  }

  function option(optionValue, text) {
    const active = optionValue === value;
    return (
      <button key={optionValue} ref={active ? selected : null} type="button" aria-pressed={active}
        onClick={() => { onChange(optionValue); close(); }}>{text}</button>
    );
  }

  return (
    <div className="release-field" data-player-shortcuts="off" ref={field} onKeyDown={handleKeys}
      onBlur={event => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}>
      <button id="release-filter" className="release-trigger" type="button" ref={trigger}
        aria-labelledby="release-label release-value" aria-expanded={open} aria-controls="release-options"
        onClick={() => setOpen(!open)}>
        <span id="release-label" className="visually-hidden">Release year or decade</span>
        <span id="release-value">{label}</span>
        <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="m5 8 5 5 5-5" />
        </svg>
      </button>
      {open && <div id="release-options" className="release-options" role="group" aria-label="Release choices">
        {option('', 'All years')}
        {decades.length > 0 && <div role="group" aria-label="Decades">
          <p aria-hidden="true">Decades</p>
          {decades.map(decade => option(`decade:${decade}`, `${decade}s`))}
        </div>}
        {years.length > 0 && <div role="group" aria-label="Years">
          <p aria-hidden="true">Years</p>
          {years.map(year => option(`year:${year}`, year))}
        </div>}
      </div>}
    </div>
  );
}
