let pending;

function hasPlayer() {
  return typeof window.YT?.Player === 'function';
}

export function loadYouTube() {
  if (pending) return pending;
  if (hasPlayer()) return Promise.resolve();

  pending = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    const previous = window.onYouTubeIframeAPIReady;
    let settled = false;

    function cleanup() {
      if (settled) return false;
      settled = true;
      clearTimeout(timeout);
      script.onerror = null;
      if (window.onYouTubeIframeAPIReady === ready) window.onYouTubeIframeAPIReady = previous;
      return true;
    }

    function fail() {
      if (!cleanup()) return;
      script.remove();
      reject(new Error('YouTube could not connect. Check your connection and retry.'));
    }

    function ready() {
      if (!hasPlayer()) {
        fail();
        return;
      }
      if (!cleanup()) return;
      resolve();
      if (typeof previous === 'function') previous();
    }

    const timeout = setTimeout(fail, 15000);
    window.onYouTubeIframeAPIReady = ready;
    script.src = 'https://www.youtube.com/iframe_api';
    script.async = true;
    script.onerror = fail;
    document.head.append(script);
  }).finally(() => {
    pending = undefined;
  });

  return pending;
}
