const shortcuts = new Map([
  [' ', 'playback'],
  ['arrowleft', 'seekBackward'],
  ['arrowright', 'seekForward'],
  ['m', 'mute'],
  ['n', 'next'],
  ['p', 'previous'],
]);

export function getShortcut(event) {
  if (event.defaultPrevented || event.isComposing || event.ctrlKey || event.altKey || event.metaKey) return;

  const target = event.target;
  if (target?.closest?.('input, textarea, select, [role="textbox"], [data-player-shortcuts="off"]')) return;
  const editable = target?.closest?.('[contenteditable]');
  if (editable && editable.getAttribute('contenteditable') !== 'false') return;

  const action = shortcuts.get(event.key.toLowerCase());
  // Space already activates the focused button or summary.
  if (action === 'playback' && target?.closest?.('button, summary, [role="button"]')) return;
  return action;
}
