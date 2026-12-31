(() => {
// ---------- Detail pages: match, player, season, opponent; search; sub-tabs ----------
(() => {
  const NV = window.NV;
  const n = NV.num, el = NV.el, slug = NV.slug, link = NV.link;
  const f1 = d3.format('.1f'), f2 = d3.format('.2f'), fc = d3.format(',');
  const T = (v, f) => (v === null || v === undefined || v === '' ? '—' : (f ? f(v) : String(v)));
  const rows = (id) => { const d = dash.data(id); return d.status === 'ok' && Array.isArray(d.data) ? d.data : []; };
  const loading = (...ids) => ids.some((id) => dash.data(id).status === 'loading');
  const seasonKey = (s) => String(s || '').replace('/', '-');
  const band = (x) => (x === null ? '' : x >= 7.5 ? 'is-hi' : x >= 7 ? 'is-good' : x >= 6.5 ? 'is-ok' : 'is-low');
  const bandColor = (x) => (x >= 7.5 ? NV.color.win : x >= 7 ? NV.color.accent : x >= 6.5 ? NV.color.draw : NV.color.loss);
  const chip = (x) => el('span', `nv-rt ${band(x)}`, x === null ? '—' : f1(x));
  const pill = (r) => el('span', `nv-pill is-${r}`, r || '?');
  const surname = (p) => { const a = String(p || '').split(' '); return a.length < 2 ? a[0] : a.slice(1).join(' '); };
  const money = (v) => (v < 0 ? '−' : '') + NV.gbp(Math.abs(v));
  const isTrue = (v) => String(v).toLowerCase() === 'true';
  const oppKey = (name) => slug(String(name || '').replace(/^Hellas /, ''));
  const fill = (tb, list, cells, opts) => {
    const o = opts || {};
    tb.replaceChildren();
    if (!list.length) {
      const tr = el('tr'), td = el('td', 'nv-l nv-none', o.empty || 'Nothing recorded.');
      td.colSpan = o.cols || 1; tr.append(td); tb.append(tr); return;
    }
    list.forEach((r) => {
      const tr = el('tr', o.cls ? o.cls(r) : null);
      if (o.key) tr.setAttribute('data-key', o.key(r).map((k) => encodeURIComponent(String(k))).join(','));
      cells(r).forEach(([v, c]) => { const td = el('td', c || null); if (v instanceof Node) td.append(v); else td.textContent = v; tr.append(td); });
      const go = o.open && o.open(r);
      if (go) link(tr, go[0], go[1], go[2]);
      tb.append(tr);
    });
  };

  // ---------- Where we are ----------
  const KINDS = ['match', 'player', 'season', 'opponent'];
  const stack = [];
  let view = null, home = null;
  const all = (sel, fn) => document.querySelectorAll(sel).forEach(fn);
  const names = { match: [], player: [], season: [], opponent: [] };
  const draw = (kind, name, fn) => { names[kind].push(name); dash.draw(name, fn); };

  const matches = () => rows('match_log').slice().sort((a, b) => String(a.season).localeCompare(String(b.season)) || Number(a.match_no) - Number(b.match_no));
  const theMatch = () => (view && view.kind === 'match' ? matches().find((r) => NV.matchKey(r) === view.key) : null);
  const theLineup = () => { const m = theMatch(); return m && m.date ? rows('player_match_ratings').filter((r) => r.date === m.date) : []; };
  const theTeam = () => { const m = theMatch(); return m && m.date ? rows('match_team_stats').find((r) => r.date === m.date) : null; };
  const is = (p) => view && view.kind === 'player' && slug(p) === view.key;
  const theName = () => {
    if (!view || view.kind !== 'player') return null;
    for (const [id, f] of [['squad_status', 'player'], ['squad_seasons', 'player'], ['shortlist', 'player'], ['transfers', 'player'], ['player_match_ratings', 'player']]) {
      const r = rows(id).find((x) => is(x[f])); if (r) return r[f];
    }
    return null;
  };
  const seasons = () => Array.from(new Set(rows('league_seasons').map((r) => r.season))).sort();
  const theSeason = () => (view && view.kind === 'season' ? seasons().find((s) => seasonKey(s) === view.key) || null : null);
  const meetings = () => (view && view.kind === 'opponent' ? matches().filter((r) => oppKey(r.opponent) === view.key) : []);

  // Sections with nothing to say are hidden
  const tidy = () => {
    if (!view) return;
    const need = {
      lineup: () => theLineup().length > 0, nolineup: () => !!theMatch() && !loading('player_match_ratings') && !theLineup().length, team: () => !!theTeam(),
      ratings: () => rows('player_match_ratings').some((r) => is(r.player)), status: () => rows('squad_status').some((r) => is(r.player)),
      adv: () => rows('adv_now').some((r) => is(r.player)), attrs: () => !!attrRows().now, scout: () => rows('shortlist_now').some((r) => is(r.player)),
      career: () => rows('squad_seasons').some((r) => is(r.player)), moves: () => rows('transfers').some((r) => is(r.player)),
      awards: () => playerEvents().length > 0, loan: () => rows('loans_now').some((r) => is(r.player)),
      smatches: () => rows('match_log').some((r) => r.season === theSeason()), sevents: () => rows('season_events').some((r) => r.season === theSeason()),
      upcoming: () => rows('fixtures_now').some((r) => !r.played && oppKey(r.opponent) === view.key), met: () => meetings().length > 0
    };
    all('#detail [data-need]', (e) => { const f = need[e.getAttribute('data-need')]; if (f) e.hidden = !f(); });
  };
  dash.onData(tidy);

  const render = () => {
    all('.nv-page', (p) => { p.hidden = p.id !== 'detail'; });
    KINDS.forEach((k) => all('#d-' + k, (s) => { s.hidden = k !== view.kind; }));
    tidy();
    dash.draw('d_back');
    names[view.kind].forEach((d) => dash.draw(d));
    dash.setLink(`${view.kind}-${view.key}`);
  };
  const toTop = () => { const t = document.querySelector('.nv-tabs'); if (t) t.scrollIntoView({ block: 'start' }); };
  const open = (kind, key, replace) => {
    if (kind === 'match' && key === 'latest') { const m = NV.thisSeason(matches()); if (!m.length) return; key = NV.matchKey(m[m.length - 1]); }
    if (kind === 'player' && key === 'topscorer') { const k = rows('kpis')[0]; if (!k) return; key = slug(k.top_scorer); }
    if (kind === 'season' && key === 'current') { const s = seasons(); if (!s.length) return; key = seasonKey(s[s.length - 1]); }
    if (!KINDS.includes(kind) || !key) return;
    if (!view) { let tab = 'overview'; all('.nv-page', (p) => { if (!p.hidden && p.id !== 'detail') tab = p.id; }); home = { tab, at: `${kind}:${key}` }; }
    else if (!replace) stack.push(view);
    view = { kind, key };
    NV.q = ''; all('#find-box', (i) => { i.value = ''; }); dash.draw('find');
    render(); toTop();
  };
  const leave = () => { view = null; stack.length = 0; all('#detail', (d) => { d.hidden = true; }); };
  const back = () => {
    if (stack.length) { view = stack.pop(); render(); toTop(); return; }
    const h = home || { tab: 'overview' };
    leave();
    all(`.nv-tab[data-tab="${h.tab}"]`, (b) => b.click());
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const t = h.at && Array.from(document.querySelectorAll('#' + h.tab + ' [data-open]')).find((e) => e.getAttribute('data-open') === h.at && e.getClientRects().length);
      if (t) { t.scrollIntoView({ block: 'center' }); if (t.focus) t.focus({ preventScroll: true }); }
    }));
  };
  const TABNAME = { overview: 'Overview', squad: 'Squad', matches: 'Matches', league: 'League', transfers: 'Transfers', scouting: 'Scouting', manager: 'Manager' };
  dash.draw('d_back', (e) => { const p = stack[stack.length - 1]; e.textContent = p ? `the ${p.kind}` : (TABNAME[home && home.tab] || 'Overview'); });

  const showGroup = (page, g) => {
    all(`#${page} .nv-group`, (s) => { s.hidden = s.getAttribute('data-group') !== g; });
    all(`#${page} .nv-subtab`, (b) => { const on = b.getAttribute('data-group') === g; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
  };
  all('.nv-tab', (b) => b.addEventListener('click', leave));
  all('[data-goto]', (b) => b.addEventListener('click', () => { leave(); if (b.getAttribute('data-goto-group')) showGroup(b.getAttribute('data-goto'), b.getAttribute('data-goto-group')); }));
  all('.nv-subtab', (b) => b.addEventListener('click', () => showGroup(b.closest('.nv-page').id, b.getAttribute('data-group'))));
  all('.nv-back', (b) => b.addEventListener('click', back));
  const activate = (t) => { const [k, ...rest] = t.getAttribute('data-open').split(':'); open(k, rest.join(':'), t.hasAttribute('data-step')); };
  all('.nv', (root) => {
    root.addEventListener('click', (e) => {
      const t = e.target.closest('[data-open]');
      if (!t || t.getAttribute('data-open') === '') return;
      const s = window.getSelection && window.getSelection();
      if (s && !s.isCollapsed && String(s).trim()) return;
      activate(t);
    });
    root.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && view) { back(); return; }
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const t = e.target;
      if (t.hasAttribute && t.hasAttribute('data-open') && t.tagName !== 'BUTTON') { e.preventDefault(); activate(t); }
    });
  });

  // Previous / next, inside the same season
  const step = (kind, name, get) => draw(kind, name, (box) => {
    box.replaceChildren();
    get().forEach(([label, key, dir]) => { const b = el('button', 'nv-step', dir < 0 ? `‹ ${label}` : `${label} ›`); b.setAttribute('data-open', `${kind}:${key}`); b.setAttribute('data-step', ''); box.append(b); });
  });

  // ---------- Match page ----------
  step('match', 'dm_step', () => {
    const m = theMatch(); if (!m) return [];
    const l = matches().filter((r) => r.season === m.season), i = l.indexOf(m), out = [];
    if (l[i - 1]) out.push([l[i - 1].opponent, NV.matchKey(l[i - 1]), -1]);
    if (l[i + 1]) out.push([l[i + 1].opponent, NV.matchKey(l[i + 1]), 1]);
    return out;
  });
  draw('match', 'dm_head', (box) => {
    box.replaceChildren();
    const m = theMatch(), t = theTeam();
    if (!m) { if (!loading('match_log')) box.append(el('p', 'nv-empty', "This match isn't in the match log.")); return; }
    const away = m.venue === 'Away';
    const side = (us) => {
      const s = el('div', 'nv-sb-team' + (us ? ' is-us' : ''));
      const nm = us ? el('b', null, 'Novara') : link(el('b', null, m.opponent), 'opponent', oppKey(m.opponent), `Every meeting with ${m.opponent}`);
      s.append(nm, el('small', null, (t && (us ? t.formation_for : t.formation_against)) || ''));
      return s;
    };
    const score = el('div', 'nv-sb-score');
    const gf = T(n(m.goals_for)), ga = T(n(m.goals_against));
    score.append(el('span', null, away ? `${ga}–${gf}` : `${gf}–${ga}`), pill(m.result));
    const top = el('p', 'nv-kicker', [m.season, m.competition, NV.date(m.date, '%a %-d %b %Y'), m.venue, t && n(t.attendance) !== null ? `${fc(n(t.attendance))} there` : null].filter(Boolean).join(' · '));
    const row = el('div', 'nv-sb-row');
    row.append(side(!away), score, side(away));
    box.append(top, row);
    if (n(m.xg_for) !== null || n(m.xg_against) !== null) {
      const xf = T(n(m.xg_for), f2), xa = T(n(m.xg_against), f2);
      box.append(el('p', 'nv-sb-xg', `xG ${away ? xa : xf} – ${away ? xf : xa}`));
    }
  });
  draw('match', 'dm_goals', (box) => {
    box.replaceChildren();
    const m = theMatch(); if (!m) return;
    const notes = String(m.notes || '');
    if (!/PoM \S[^;]*\(\d/.test(notes)) { box.append(el('p', null, notes || 'No notes for this match.')); return; }
    const parts = notes.split('; ');
    const add = (h, txt, cls) => { const d = el('div', 'nv-goalrow' + (cls ? ' ' + cls : '')); d.append(el('small', null, h), el('span', null, txt)); box.append(d); };
    parts.forEach((p) => {
      let s = p;
      const st = s.match(/^((?:Final|Semi-final|Quarter-final|Preliminary Round|First Round|Second Round|Third Round|Round of \d+|Play-off)[^.]*)\. ?/);
      if (st) { add('Stage', st[1]); s = s.slice(st[0].length); }
      if (!s) return;
      if (s.startsWith('PoM ')) add('Player of the match', s.slice(4));
      else if (s.startsWith('red: ')) add('Sent off', s.slice(5));
      else if (s.startsWith(m.opponent + ': ')) add(m.opponent, s.slice(m.opponent.length + 2));
      else add('Novara', s, 'is-us');
    });
  });
  // Team stats: each row's label is in the page, these fill the numbers and bars
  const pairOf = (k) => { const t = theTeam(), m = theMatch(); return k === 'xg' ? [m && n(m.xg_for), m && n(m.xg_against)] : [t && n(t[k + '_for']), t && n(t[k + '_against'])]; };
  draw('match', 'dm_val', (e) => {
    const [a, b] = pairOf(e.getAttribute('data-k')), v = e.getAttribute('data-side') === 'for' ? a : b;
    const pct = /possession|pass_completion/.test(e.getAttribute('data-k'));
    e.textContent = v === null || v === undefined ? '—' : e.getAttribute('data-k') === 'xg' ? f2(v) : `${v}${pct ? '%' : ''}`;
  });
  draw('match', 'dm_bar', (e) => {
    e.replaceChildren();
    const [a, b] = pairOf(e.getAttribute('data-k')), tot = (a || 0) + (b || 0);
    [[a, 'is-us'], [b, '']].forEach(([v, c]) => { const s = el('span', c); s.style.width = tot ? `${((v || 0) / tot) * 100}%` : '50%'; if (!tot) s.style.opacity = '.3'; e.append(s); });
  });
  const LINES = [[/^GK/, 91], [/^D /, 74], [/^WB/, 64], [/^DM/, 57], [/^M /, 45], [/^AM/, 31], [/^ST/, 10]];
  draw('match', 'dm_pitch', (box) => {
    box.replaceChildren();
    const xi = theLineup().filter((r) => isTrue(r.started));
    const by = d3.group(xi, (r) => r.position_played || '?');
    by.forEach((list, pos) => list.forEach((r, i) => {
      const y = (LINES.find(([re]) => re.test(pos)) || [null, 50])[1];
      const sideL = /\(.*L/.test(pos), sideR = /\(.*R/.test(pos);
      const c = list.length;
      const x = sideL ? 13 : sideR ? 87 : c === 1 ? 50 : c === 2 ? [37, 63][i] : c === 3 ? [28, 50, 72][i] : 20 + (60 / (c - 1)) * i;
      const p = link(el('div', 'nv-pp'), 'player', slug(r.player), r.player);
      p.style.left = x + '%'; p.style.top = (/^D \(C/.test(pos) ? 77 : y) + '%';
      const marks = `${'⚽'.repeat(Math.min(n(r.goals) || 0, 4))}${'🅰'.repeat(Math.min(n(r.assists) || 0, 4))}${isTrue(r.red) ? '🟥' : isTrue(r.yellow) ? '🟨' : ''}`;
      p.append(chip(n(r.rating)), el('b', null, surname(r.player)));
      if (marks) p.append(el('small', null, marks));
      box.append(p);
    }));
  });
  draw('match', 'dm_players', (tb) => {
    const l = theLineup().slice().sort((a, b) => (isTrue(b.started) - isTrue(a.started)) || (n(b.rating) || 0) - (n(a.rating) || 0));
    fill(tb, l, (r) => [
      [r.player, 'nv-l'], [isTrue(r.started) ? T(r.position_played) : `Sub${r.position_played ? ', ' + r.position_played : ''}`, 'nv-l'], [T(n(r.minutes))], [chip(n(r.rating))], [T(n(r.goals))], [T(n(r.assists))],
      [`${T(n(r.shots))} (${T(n(r.shots_on_target))})`], [T(n(r.key_passes))], [`${T(n(r.passes_completed))}/${T(n(r.passes_attempted))}`], [T(n(r.tackles_won))], [T(n(r.interceptions))], [T(n(r.headers_won))],
      [T(n(r.distance_km), f1)], [T(n(r.xg), f2)], [T(n(r.xa), f2)], [isTrue(r.red) ? 'Red' : isTrue(r.yellow) ? 'Yellow' : '—']
    ], { key: (r) => [r.date, r.player], open: (r) => ['player', slug(r.player), r.player], cols: 16, cls: (r) => (isTrue(r.started) ? null : 'is-sub') });
  });
  const matchCells = (r) => [[NV.date(r.date, '%-d %b %Y') || `Match ${r.match_no}`, 'nv-l'], [r.competition || '—', 'nv-l'], [r.opponent, 'nv-l'], [r.venue || '—', 'nv-l'], [pill(r.result)], [n(r.goals_for) === null ? '—' : `${r.goals_for}–${r.goals_against}`], [n(r.xg_for) === null ? '—' : f2(n(r.xg_for))], [n(r.xg_against) === null ? '—' : f2(n(r.xg_against))]];
  const matchOpts = (empty) => ({ open: (r) => ['match', NV.matchKey(r), `${r.opponent}, full match`], cols: 8, empty });
  draw('match', 'dm_h2h', (tb) => {
    const m = theMatch(); if (!m) { tb.replaceChildren(); return; }
    fill(tb, matches().filter((r) => oppKey(r.opponent) === oppKey(m.opponent) && r !== m).reverse(), matchCells, matchOpts('No other meetings logged.'));
  });

  // ---------- Player page ----------
  const attrRows = () => {
    const mine = rows('squad_attributes').filter((r) => is(r.Player)).sort((a, b) => Number(a.export_seq) - Number(b.export_seq));
    if (mine.length) { const now = mine[mine.length - 1]; const before = mine.length > 1 ? mine[0] : null; return { now, before }; }
    const s = rows('shortlist').find((r) => is(r.player));
    return { now: s || null, before: null, scouted: !!s };
  };
  const playerEvents = () => { const nm = theName(); if (!nm) return []; const last = surname(nm); return rows('season_events').filter((r) => /Award|Milestone|Injury|Records/i.test(r.type) && (String(r.detail).includes(nm) || (last.length > 3 && new RegExp(`(^|[^\\p{L}])${last.replace(/[^\p{L}\p{N} '-]/gu, '.')}($|[^\\p{L}])`, 'u').test(String(r.detail))))); };
  const latestStats = () => { const l = rows('squad_seasons').filter((r) => is(r.player)); return l.find((r) => r.apps !== null) || null; };
  draw('player', 'dp_name', (e) => { const nm = theName(); e.textContent = nm || (loading('squad_status', 'squad_seasons', 'shortlist') ? '…' : 'Player not found'); });
  draw('player', 'dp_line', (e) => {
    const c = rows('contracts_now').find((r) => is(r.player)), s = rows('shortlist_now').find((r) => is(r.player)), g = rows('player_register').find((r) => is(r.player));
    const bits = c ? [c.position, c.age && `${c.age} years old`, c.nationality, c.height_cm && `${c.height_cm} cm`, c.preferred_foot, c.personality]
      : s ? [s.position, s.age && `${s.age} years old`, s.nationality, s.club] : g ? [g.position] : [];
    e.textContent = bits.filter(Boolean).join(' · ') || '—';
  });
  draw('player', 'dp_status', (e) => {
    const c = rows('contracts_now').find((r) => is(r.player)), s = rows('shortlist_now').find((r) => is(r.player)), g = rows('player_register').find((r) => is(r.player));
    e.textContent = c ? (c.on_loan || c.squad_status || 'First team') : g ? g.status : s ? 'On your shortlist' : '—';
  });
  draw('player', 'dp_season', (e) => { const r = latestStats(), s = rows('shortlist_now').find((x) => is(x.player)); e.textContent = r ? `${r.season} for Novara` : s ? 'This season' : 'No season stats'; });
  draw('player', 'dp_val', (e) => {
    const k = e.getAttribute('data-k'), r = latestStats() || rows('shortlist_now').find((x) => is(x.player));
    const v = r ? r[k] : null;
    e.textContent = v === null || v === undefined ? '—' : k === 'avg_rating' ? f2(v) : fc(v);
  });
  const myGames = () => rows('player_match_ratings').filter((r) => is(r.player)).sort((a, b) => String(a.date).localeCompare(String(b.date)));
  draw('player', 'dp_chart', (box) => {
    box.replaceChildren();
    const l = myGames().filter((r) => n(r.rating) !== null).slice(-30);
    if (!l.length) return;
    const W = box.clientWidth || 600, H = 190, m = { top: 18, right: 6, bottom: 20, left: 24 };
    const x = d3.scaleBand().domain(l.map((r) => r.date)).range([m.left, Math.min(W - m.right, m.left + l.length * 48)]).padding(0.2), lo = Math.min(5.5, d3.min(l, (r) => n(r.rating)) - 0.2);
    const y = d3.scaleLinear().domain([lo, 10]).range([H - m.bottom, m.top]);
    const svg = d3.select(box).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('height', H).attr('role', 'img').attr('aria-label', `Match ratings in the last ${l.length} games, from ${f1(d3.min(l, (r) => n(r.rating)))} to ${f1(d3.max(l, (r) => n(r.rating)))}`);
    [6, 7, 8, 9, 10].forEach((v) => { svg.append('line').attr('x1', m.left).attr('x2', W - m.right).attr('y1', y(v)).attr('y2', y(v)).style('stroke', NV.color.grid); svg.append('text').attr('x', m.left - 6).attr('y', y(v)).attr('text-anchor', 'end').attr('dominant-baseline', 'middle').text(v); });
    const tip = el('div', 'nv-tip'); tip.hidden = true;
    const g = svg.selectAll('g.b').data(l).join('g').attr('data-open', (r) => `match:${r.date}`).style('cursor', 'pointer');
    g.append('rect').attr('x', (r) => x(r.date)).attr('width', x.bandwidth()).attr('y', (r) => y(n(r.rating))).attr('height', (r) => y(lo) - y(n(r.rating))).style('fill', (r) => bandColor(n(r.rating)));
    if (x.bandwidth() > 20) g.append('text').attr('x', (r) => x(r.date) + x.bandwidth() / 2).attr('y', (r) => y(n(r.rating)) - 5).attr('text-anchor', 'middle').text((r) => f1(n(r.rating)));
    g.append('rect').attr('x', (r) => x(r.date) - x.step() * 0.1).attr('width', x.step()).attr('y', 0).attr('height', H - m.bottom).style('fill', 'transparent')
      .on('pointerenter pointermove', (e, r) => {
        tip.replaceChildren(el('b', null, `${f1(n(r.rating))} v ${r.opponent}`), el('div', null, `${NV.date(r.date)} · ${r.result} · ${T(n(r.minutes))} mins`));
        tip.hidden = false; const cx = x(r.date) + x.bandwidth() / 2;
        tip.style.left = Math.max(0, Math.min(box.clientWidth - tip.offsetWidth, cx - tip.offsetWidth / 2)) + 'px'; tip.style.top = '-10px';
      }).on('pointerleave', () => { tip.hidden = true; });
    svg.append('text').attr('x', m.left).attr('y', H - 4).text(NV.date(l[0].date, '%b %Y'));
    if (l.length > 3) svg.append('text').attr('x', x.range()[1]).attr('y', H - 4).attr('text-anchor', 'end').text(NV.date(l[l.length - 1].date, '%b %Y'));
    box.append(tip);
  });
  draw('player', 'dp_games', (tb) => fill(tb, myGames().reverse(), (r) => [
    [NV.date(r.date, '%-d %b %Y'), 'nv-l'], [`${r.opponent} (${r.venue === 'Home' ? 'h' : r.venue === 'Away' ? 'a' : 'n'})`, 'nv-l'], [pill(r.result)], [isTrue(r.started) ? T(r.position_played) : 'Sub', 'nv-l'], [T(n(r.minutes))], [chip(n(r.rating))], [T(n(r.goals))], [T(n(r.assists))],
    [T(n(r.shots))], [T(n(r.key_passes))], [T(n(r.tackles_won))], [T(n(r.xg), f2)], [T(n(r.xa), f2)]
  ], { key: (r) => [r.date, r.player], open: (r) => ['match', r.date, `${r.opponent}, full match`], cols: 13 }));
  draw('player', 'dp_attr_h', (e) => { const a = attrRows().now; e.textContent = a && isKeeper(a) ? 'Goalkeeping' : 'Technical'; });
  const GROUPS = {
    technical: ['Corners','Crossing','Dribbling','Finishing','First Touch','Free Kick Taking','Heading','Long Shots','Long Throws','Marking','Passing','Penalty Taking','Tackling','Technique'],
    mental: ['Aggression','Anticipation','Bravery','Composure','Concentration','Decisions','Determination','Flair','Leadership','Off The Ball','Positioning','Team Work','Vision','Work Rate'],
    physical: ['Acceleration','Agility','Balance','Jumping Reach','Natural Fitness','Pace','Stamina','Strength'],
    goalkeeping: ['Aerial Reach','Command Of Area','Communication','Eccentricity','Handling','Kicking','One On Ones','Punching','Reflexes','Rushing Out (Tendency)','Throwing']
  };
  const isKeeper = (a) => Number(a.Handling) >= 7 || /^GK/.test(a.position || a.Picked || '');
  draw('player', 'dp_attrs', (box) => {
    box.replaceChildren();
    const { now, before } = attrRows(); if (!now) return;
    let g = box.getAttribute('data-k'); if (g === 'technical' && isKeeper(now)) g = 'goalkeeping';
    GROUPS[g].forEach((k) => {
      const raw = String(now[k] ?? '').trim(), v = Number(raw.split('-')[0]), b = before ? Number(before[k]) : NaN;
      const row = el('div', 'nv-at'), d = Number.isFinite(b) && raw && !raw.includes('-') ? v - b : 0;
      row.append(el('span', null, k), el('i', d > 0 ? 'nv-up' : d < 0 ? 'nv-down' : null, d ? (d > 0 ? `▲${d}` : `▼${-d}`) : ''), el('b', !raw ? 'is-none' : v >= 15 ? 'is-top' : v >= 12 ? 'is-good' : v <= 6 ? 'is-low' : null, raw ? raw.replace('-', '–') : '?'));
      box.append(row);
    });
  });
  draw('player', 'dp_attr_note', (e) => {
    const { now, before, scouted } = attrRows(); if (!now) { e.textContent = '—'; return; }
    e.textContent = scouted ? 'What FM shows you so far; a ? is still hidden.' : `From ${now.export_label}.${before ? ` Arrows show the change since ${before.export_label}.` : ''}`;
  });
  draw('player', 'dp_info', (e) => {
    const k = e.getAttribute('data-k'), c = rows('contracts_now').find((r) => is(r.player)), f = rows('fitness_now').find((r) => is(r.player));
    const v = {
      condition: f && f.condition_pct !== null ? `${f.condition_pct}%` : null, sharpness: f && f.match_sharpness_pct !== null ? `${f.match_sharpness_pct}%` : null, morale: f && f.morale,
      availability: f ? (f.injury ? `${f.injury}. ${f.injury_return || ''}` : f.suspension ? `Suspended, ${f.suspension}` : 'Available') : null,
      wage: c && c.wage_weekly_gbp !== null ? `${NV.gbp(c.wage_weekly_gbp)} a week` : null, expires: c && c.contract_expires ? `${NV.date(c.contract_expires)} (${c.months_left} months)` : null,
      clause: c ? (c.release_clause_gbp === null ? 'None' : NV.gbp(c.release_clause_gbp)) : null, value: c && c.value_gbp !== null ? NV.gbp(c.value_gbp) : null, caps: c && c.caps ? `${c.caps} for ${c.intl_country}` : 'None'
    }[k];
    e.textContent = T(v);
  });
  draw('player', 'dp_adv', (e) => {
    const r = rows('adv_now').find((x) => is(x.player)), k = e.getAttribute('data-k'), v = r ? r[k] : null;
    e.textContent = v === null || v === undefined ? '—' : /pct/.test(k) ? `${v}%` : /mistakes|clean_sheets/.test(k) ? String(v) : /distance/.test(k) ? `${f1(v)} km` : f2(v);
  });
  draw('player', 'dp_career', (tb) => fill(tb, rows('squad_seasons').filter((r) => is(r.player)), (r) => [[r.season, 'nv-l'], [r.status, 'nv-l'], [T(r.apps)], [T(r.goals)], [T(r.assists)], [T(r.avg_rating, f2)], [T(r.minutes, fc)]], { key: (r) => [r.season, r.player], open: (r) => (seasons().includes(r.season) ? ['season', seasonKey(r.season), `${r.season} season`] : null), cols: 7 }));
  const fee = (r) => (r.fee_gbp === null || r.fee_gbp === '' || r.fee_gbp === undefined ? (/^Loan/.test(r.type) ? 'Loan' : '—') : Number(r.fee_gbp) === 0 ? 'Free' : NV.gbp(Number(r.fee_gbp)) + (r.fee_max_gbp ? ` (up to ${NV.gbp(Number(r.fee_max_gbp))})` : ''));
  draw('player', 'dp_moves', (tb) => fill(tb, rows('transfers').filter((r) => is(r.player)).sort((a, b) => String(b.date || b.season).localeCompare(String(a.date || a.season))), (r) => [[r.season, 'nv-l'], [T(NV.date(r.date)), 'nv-l'], [r.direction, 'nv-l'], [T(r.club), 'nv-l'], [r.type, 'nv-l'], [fee(r)]], { cols: 6 }));
  draw('player', 'dp_loan', (e) => { const r = rows('loans_now').find((x) => is(x.player)); e.textContent = r ? `At ${r.club}${r.club_division ? ` (${r.club_division})` : ''}${r.loan_ends ? ` until ${NV.date(r.loan_ends)}` : ''}: ${T(r.apps)} apps, ${T(r.goals)} goals, ${T(r.assists)} assists, average ${T(r.avg_rating, f2)}.` : '—'; });
  draw('player', 'dp_scout', (e) => { const r = rows('shortlist_now').find((x) => is(x.player)); e.textContent = r ? [`Shortlists: ${r.shortlists}`, `club: ${r.club}`, r.value_gbp !== null && `value ${NV.gbp(r.value_gbp)}`, r.asking_price_gbp !== null && `asking price ${NV.gbp(r.asking_price_gbp)}`, r.wage_weekly_gbp !== null && `wants about ${NV.gbp(r.wage_weekly_gbp)} a week`, r.contract_expires && `contract to ${NV.date(r.contract_expires, '%b %Y')}`, `${r.known} of 47 attributes visible, exact or as a range`].filter(Boolean).join(' · ') : '—'; });
  const events = (ol, list) => { ol.replaceChildren(); list.forEach((r) => { const li = el('li', `is-${String(r.type).replace(/\s+/g, '-')}`); li.append(el('small', null, `${r.type} · ${r.when}`), document.createTextNode(r.detail)); ol.append(li); }); };
  draw('player', 'dp_awards', (ol) => events(ol, playerEvents().slice().reverse()));

  // ---------- Season page ----------
  step('season', 'ds_step', () => { const l = seasons(), i = l.indexOf(theSeason()), out = []; if (i > 0) out.push([l[i - 1], seasonKey(l[i - 1]), -1]); if (i >= 0 && l[i + 1]) out.push([l[i + 1], seasonKey(l[i + 1]), 1]); return out; });
  const sRow = () => rows('league_seasons').find((r) => r.season === theSeason());
  draw('season', 'ds_name', (e) => { e.textContent = theSeason() || '—'; });
  draw('season', 'ds_line', (e) => { const r = sRow(); e.textContent = r ? [r.division, r.outcome || r.status, r.as_of && `as of ${NV.date(r.as_of)}`].filter(Boolean).join(' · ') : '—'; });
  draw('season', 'ds_val', (e) => {
    const r = sRow(), k = e.getAttribute('data-k'); if (!r) { e.textContent = '—'; return; }
    e.textContent = k === 'pos' ? NV.ord(Number(r.position)) : k === 'rec' ? `${r.won}-${r.drawn}-${r.lost}` : k === 'goals' ? `${r.goals_for}–${r.goals_against}` : T(r[k]);
  });
  draw('season', 'ds_matches', (tb) => fill(tb, matches().filter((r) => r.season === theSeason()).reverse(), matchCells, matchOpts('No matches logged for this season.')));
  draw('season', 'ds_squad', (tb) => fill(tb, rows('squad_seasons').filter((r) => r.season === theSeason()).sort((a, b) => ((b.goals || 0) + (b.assists || 0)) - ((a.goals || 0) + (a.assists || 0)) || (b.apps ?? -1) - (a.apps ?? -1)), (r) => [[r.player, 'nv-l'], [T(r.position), 'nv-l'], [r.status, 'nv-l'], [T(r.apps)], [T(r.goals)], [T(r.assists)], [T(r.avg_rating, f2)]], { key: (r) => [r.season, r.player], open: (r) => ['player', slug(r.player), r.player], cols: 7 }));
  draw('season', 'ds_moves', (tb) => fill(tb, rows('transfers').filter((r) => r.season === theSeason()).sort((a, b) => String(b.date || '').localeCompare(String(a.date || ''))), (r) => [[r.player, 'nv-l'], [r.direction, 'nv-l'], [T(r.club), 'nv-l'], [r.type, 'nv-l'], [T(NV.date(r.date)), 'nv-l'], [fee(r)]], { open: (r) => ['player', slug(r.player), r.player], cols: 6, empty: 'No transfers logged.' }));
  draw('season', 'ds_events', (ol) => events(ol, rows('season_events').filter((r) => r.season === theSeason()).sort((a, b) => Number(a.event_no) - Number(b.event_no))));

  // ---------- Opponent page ----------
  const count = (l, r) => l.filter((m) => m.result === r).length;
  draw('opponent', 'do_name', (e) => { const m = meetings(), f = rows('fixtures_now').find((r) => view && oppKey(r.opponent) === view.key); e.textContent = m.length ? m[m.length - 1].opponent : f ? f.opponent : '—'; });
  draw('opponent', 'do_val', (e) => {
    const l = meetings(), k = e.getAttribute('data-k');
    e.textContent = k === 'played' ? l.length : k === 'goals' ? `${d3.sum(l, (m) => n(m.goals_for))}–${d3.sum(l, (m) => n(m.goals_against))}` : count(l, k);
  });
  draw('opponent', 'do_next', (tb) => fill(tb, rows('fixtures_now').filter((r) => !r.played && view && oppKey(r.opponent) === view.key), (r) => [[NV.date(r.date, '%a %-d %b %Y'), 'nv-l'], [[r.competition, r.stage].filter(Boolean).join(' · '), 'nv-l'], [r.venue, 'nv-l']], { cols: 3 }));
  draw('opponent', 'do_matches', (tb) => fill(tb, meetings().reverse(), matchCells, matchOpts('Novara have not played them in the logged matches.')));

  // ---------- Search ----------
  NV.q = '';
  dash.draw('find', (ul) => {
    ul.replaceChildren();
    const q = slug(NV.q || ''); if (q.length < 2) return;
    const hit = (s) => { const t = slug(s); return t.startsWith(q) || t.includes('-' + q) || (q.length > 3 && t.includes(q)); };
    const out = [], seen = new Set();
    const add = (kind, key, title, sub) => { const id = kind + ':' + key; if (seen.has(id)) return; seen.add(id); out.push([kind, key, title, sub]); };
    rows('player_register').filter((r) => hit(r.player)).forEach((r) => add('player', slug(r.player), r.player, `Player · ${r.status}`));
    rows('shortlist_now').filter((r) => hit(r.player)).forEach((r) => add('player', slug(r.player), r.player, `Shortlist · ${r.shortlists}`));
    matches().reverse().filter((r) => hit(r.opponent)).forEach((r) => add('opponent', oppKey(r.opponent), r.opponent, 'Opponent'));
    rows('fixtures_now').filter((r) => hit(r.opponent)).forEach((r) => add('opponent', oppKey(r.opponent), r.opponent, 'Opponent'));
    seasons().filter((s) => seasonKey(s).includes(q)).forEach((s) => add('season', seasonKey(s), s, 'Season'));
    if (!out.length) { ul.append(el('li', 'nv-none', loading('player_register', 'match_log') ? 'Loading…' : 'No player, club or season matches that.')); return; }
    out.slice(0, 8).forEach(([k, key, t, s]) => { const li = link(el('li'), k, key, t); li.append(el('b', null, t), el('small', null, s)); ul.append(li); });
  });
  all('#find-box', (i) => {
    i.addEventListener('input', () => { NV.q = i.value; dash.draw('find'); });
    i.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); i.value = ''; NV.q = ''; dash.draw('find'); } if (e.key === 'Enter') { const f = document.querySelector('.nv-find [data-open]'); if (f) activate(f); } });
  });

  // ---------- Links straight to a page, and printing ----------
  const h = decodeURIComponent((location.hash || '').replace('#', '')).match(/^(match|player|season|opponent)-(.+)$/);
  if (h) { home = { tab: 'overview' }; view = { kind: h[1], key: h[2] }; render(); }
  let groups = null;
  window.addEventListener('beforeprint', () => { if (groups === null) { groups = Array.from(document.querySelectorAll('.nv-group')).map((g) => [g, g.hidden]); groups.forEach(([g]) => { g.hidden = false; }); } });
  window.addEventListener('afterprint', () => { if (groups !== null) { groups.forEach(([g, was]) => { g.hidden = was; }); groups = null; if (view) render(); } });
})();
})();
