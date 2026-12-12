(() => {
  'use strict';

  const key = window.KGAME_STORAGE_NAMESPACE + '-sights';
  const limit = 64;
  const validId = id => typeof id === 'string' && id.length <= 32 && /^[a-z]/.test(id) && !/[^a-z0-9-]/.test(id);

  function read() {
    let raw;
    try { raw = window.localStorage.getItem(key); } catch { return null; }
    if (raw === null) return [];
    let data;
    try { data = JSON.parse(raw); } catch { return []; }
    // Unknown schemas and unreadable storage must not be overwritten.
    if (data?.schema !== 1) return null;
    return Array.isArray(data.seen) ? data.seen : [];
  }

  window.KGameSights = {
    list() {
      const seen = read();
      return seen ? [...new Set(seen.filter(validId))].slice(0, limit) : [];
    },
    see(id) {
      if (!validId(id)) return;
      const seen = read();
      if (!seen || seen.includes(id) || seen.length >= limit) return;
      try {
        window.localStorage.setItem(key, JSON.stringify({schema: 1, seen: [...seen, id]}));
      } catch { /* Collection must never interrupt the page. */ }
    }
  };
})();
