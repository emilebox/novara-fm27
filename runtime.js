// Stands in for the parts of Claude's dashboard runtime that the page scripts use:
// loads data/*.csv, then offers dash.data, dash.calc, dash.draw, dash.onData and dash.setLink.
(() => {
  const SETS = ['match_log', 'league_seasons', 'league_history', 'manager_record', 'transfers', 'season_events', 'player_season_stats', 'squad_attributes', 'player_careers', 'player_match_ratings', 'match_team_stats', 'player_advanced_stats', 'squad_status', 'loaned_out', 'fixtures', 'club_status', 'shortlist', 'shortlist_lists'];
  const raw = {}, calcs = {}, draws = {}, root = document.getElementById('site'), msg = document.getElementById('site-msg');
  const fail = (where, e) => console.error('dashboard: ' + where, e);

  const data = (id) => {
    if (raw[id]) return { status: 'ok', data: raw[id] };
    const c = calcs[id];
    if (!c) return { status: 'missing', data: [] };
    if (!c.result) {
      const inputs = c.inputs.map(data), bad = inputs.find((i) => i.status !== 'ok');
      if (bad) return { status: bad.status, data: [] };
      try { c.result = { status: 'ok', data: c.fn(...inputs.map((i) => i.data)) }; } catch (e) { fail(id, e); c.result = { status: 'error', data: [] }; }
    }
    return c.result;
  };
  const drawOne = (name, el) => {
    const d = draws[name];
    if (!d || el.closest('[hidden]')) return;
    try {
      if (typeof d === 'function') d(el);
      else { if (!('_drawn' in el)) el._drawn = d.mount ? d.mount(el) : undefined; d.update(el, el._drawn); }
      el.classList.remove('dash-skeleton');
    } catch (e) { fail(name, e); }
  };
  window.dash = {
    data,
    calc: (id, spec) => { calcs[id] = spec; },
    draw(name, how) {
      if (how) draws[name] = how;
      document.querySelectorAll(`[data-draw="${name}"]`).forEach((el) => drawOne(name, el));
    },
    onData: (fn) => { try { fn(); } catch (e) { fail('onData', e); } },
    setLink: (id) => { history.replaceState(null, '', id ? '#' + encodeURIComponent(id) : location.pathname + location.search); }
  };
  // Hidden parts are drawn when they are first shown.
  new MutationObserver((list) => {
    const shown = new Set();
    list.forEach(({ target }) => {
      if (target.hidden || target.closest('[hidden]') || target.classList.contains('nv-tip')) return;
      if (target.dataset.draw) shown.add(target);
      target.querySelectorAll('[data-draw]').forEach((el) => shown.add(el));
    });
    shown.forEach((el) => drawOne(el.dataset.draw, el));
  }).observe(root, { subtree: true, attributes: true, attributeFilter: ['hidden'] });

  // For the Android app: closes an open match, player, season or opponent page. True if there was one.
  window.novaraBack = () => {
    const detail = document.getElementById('detail');
    if (!detail || detail.hidden) return false;
    detail.querySelector('.nv-back').click();
    return true;
  };
  window.addEventListener('hashchange', () => location.reload());

  const script = (src) => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error(src)); document.body.append(s); });
  const get = async (id) => {
    const r = await fetch(`data/${id}.csv`, { cache: 'no-cache' });
    if (!r.ok) throw new Error(`${id}: ${r.status}`);
    raw[id] = d3.csvParse(await r.text(), (row) => { const o = {}; for (const k in row) o[k] = row[k] === '' ? null : row[k]; return o; });
  };
  (async () => {
    try {
      await Promise.all(SETS.map(get));
      root.hidden = false; msg.hidden = true;
      for (const s of ['app.js', 'history.js', 'extra.js', 'detail.js']) await script(s);
      document.documentElement.dataset.ready = 'true';
    } catch (e) {
      fail('load', e);
      root.hidden = true; msg.hidden = false;
      msg.textContent = 'The dashboard could not load. Check your connection and try again.';
    }
  })();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
