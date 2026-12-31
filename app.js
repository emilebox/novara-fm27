(() => {
// ---------- Calculations ----------
dash.calc('season_now', {
  title: 'Latest season snapshot, with attribute averages',
  description: 'Rows from the most recent snapshot in the season stats, joined by player name to the squad export\'s attribute averages.',
  inputs: ['player_season_stats', 'squad_attributes'],
  fn: (stats, attrs) => {
    const groups = {
      technical: ['Corners','Crossing','Dribbling','Finishing','First Touch','Free Kick Taking','Heading','Long Shots','Long Throws','Marking','Passing','Penalty Taking','Tackling','Technique'],
      mental: ['Aggression','Anticipation','Bravery','Composure','Concentration','Decisions','Determination','Flair','Leadership','Off The Ball','Positioning','Team Work','Vision','Work Rate'],
      physical: ['Acceleration','Agility','Balance','Jumping Reach','Natural Fitness','Pace','Stamina','Strength'],
      goalkeeping: ['Aerial Reach','Command Of Area','Communication','Eccentricity','Handling','Kicking','One On Ones','Punching','Reflexes','Rushing Out (Tendency)','Throwing']
    };
    const norm = (s) => String(s || '').normalize('NFC').trim();
    const avg = (r, cols) => {
      const v = cols.map((c) => Number(r[c])).filter((x) => Number.isFinite(x));
      return v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10 : null;
    };
    const byName = new Map(attrs.slice().sort((x, y) => (Number(x.export_seq) || 0) - (Number(y.export_seq) || 0)).map((r) => [norm(r.Player), r]));
    const latest = stats.reduce((m, r) => (r.snapshot_date > m ? r.snapshot_date : m), '');
    const num = (x) => (x === null || x === '' || x === undefined ? null : Number(x));
    return stats.filter((r) => r.snapshot_date === latest).map((r) => {
      const a = byName.get(norm(r.player));
      const isGK = /^GK/.test(r.position);
      return {
        player: r.player, season: r.season, snapshot: r.snapshot, snapshot_date: r.snapshot_date,
        position: r.position,
        apps: num(r.starts) + num(r.sub_apps), starts: num(r.starts), sub_apps: num(r.sub_apps),
        minutes: num(r.minutes), goals: num(r.goals), assists: num(r.assists),
        goal_contributions: num(r.goals) + num(r.assists),
        avg_rating: num(r.avg_rating), pom: num(r.pom), game_win_pct: num(r.game_win_pct),
        tech_or_gk: a ? avg(a, isGK ? groups.goalkeeping : groups.technical) : null,
        mental: a ? avg(a, groups.mental) : null,
        physical: a ? avg(a, groups.physical) : null
      };
    });
  }
});

dash.calc('squad_next', {
  title: 'Current squad, from the newest attribute export',
  description: 'Every player in the newest squad export, marked new, back from loan or staying against the previous export, with attribute averages and the change in their summed attributes since that export.',
  inputs: ['squad_attributes', 'player_season_stats', 'transfers'],
  fn: (attrs, stats, moves) => {
    const groups = {
      technical: ['Corners','Crossing','Dribbling','Finishing','First Touch','Free Kick Taking','Heading','Long Shots','Long Throws','Marking','Passing','Penalty Taking','Tackling','Technique'],
      mental: ['Aggression','Anticipation','Bravery','Composure','Concentration','Decisions','Determination','Flair','Leadership','Off The Ball','Positioning','Team Work','Vision','Work Rate'],
      physical: ['Acceleration','Agility','Balance','Jumping Reach','Natural Fitness','Pace','Stamina','Strength'],
      goalkeeping: ['Aerial Reach','Command Of Area','Communication','Eccentricity','Handling','Kicking','One On Ones','Punching','Reflexes','Rushing Out (Tendency)','Throwing']
    };
    const norm = (s) => String(s || '').normalize('NFC').trim();
    const avg = (r, cols) => { const v = cols.map((c) => Number(r[c])).filter((x) => Number.isFinite(x)); return v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10 : null; };
    const every = [...groups.technical, ...groups.mental, ...groups.physical, ...groups.goalkeeping];
    const total = (r) => every.reduce((s, c) => s + (Number(r[c]) || 0), 0);
    const seqs = [...new Set(attrs.map((r) => Number(r.export_seq)).filter((x) => Number.isFinite(x)))].sort((a, b) => a - b);
    if (!seqs.length) return [];
    const last = seqs[seqs.length - 1], prev = seqs.length > 1 ? seqs[seqs.length - 2] : null;
    const before = new Map(attrs.filter((r) => Number(r.export_seq) === prev).map((r) => [norm(r.Player), r]));
    const pos = new Map();
    stats.slice().sort((a, b) => String(a.snapshot_date).localeCompare(String(b.snapshot_date))).forEach((r) => pos.set(norm(r.player), r.position));
    const loanedOut = new Set(moves.filter((m) => m.direction === 'Out' && /Loan/.test(m.type)).map((m) => norm(m.player)));
    const slotRank = (s) => (s === '-' || !s ? 999 : /^S\d+/.test(s) ? 100 + Number(s.slice(1)) : 0);
    return attrs.filter((r) => Number(r.export_seq) === last).map((r, i) => {
      const p = norm(r.Player), b = before.get(p);
      const gk = avg(r, groups.goalkeeping);
      const isGK = r.Picked === 'GK' || /^GK/.test(pos.get(p) || '') || gk >= 8;
      return {
        player: r.Player, export_label: r.export_label, slot: r.Picked === '-' ? 'Not in matchday squad' : /^S\d+/.test(r.Picked) ? `Sub ${r.Picked.slice(1)}` : r.Picked,
        flag: r.Inf || '', last_position: pos.get(p) || null,
        status: b ? 'Staying' : loanedOut.has(p) ? 'Back from loan' : 'New',
        tech_or_gk: isGK ? gk : avg(r, groups.technical), mental: avg(r, groups.mental), physical: avg(r, groups.physical),
        change: b ? total(r) - total(b) : null, order: slotRank(r.Picked) * 100 + i
      };
    }).sort((a, b) => a.order - b.order);
  }
});

dash.calc('squad_cards', {
  title: 'Squad cards',
  description: 'The latest snapshot, grouped by position line, with players who have since left marked from the transfer list.',
  inputs: ['season_now', 'transfers'],
  fn: (players, moves) => {
    const outs = new Map(moves.filter((m) => m.direction === 'Out').map((m) => [m.player, m]));
    const line = (p) => (/^GK/.test(p) ? 'GK' : /^D[ /]/.test(p) ? 'DEF' : /^ST/.test(p) ? 'FWD' : 'MID');
    const order = { GK: 0, DEF: 1, MID: 2, FWD: 3 };
    return players.map((p) => {
      const o = outs.get(p.player);
      return { ...p, line: line(p.position), left_to: o ? o.club : null, left_type: o ? (/Loan/.test(o.type) ? 'On loan' : 'Sold') : null };
    }).sort((a, b) => order[a.line] - order[b.line] || b.minutes - a.minutes);
  }
});

dash.calc('league_now', {
  title: 'Current league standing',
  description: 'The latest season in the league records, with last season\'s finish for comparison.',
  inputs: ['league_seasons'],
  fn: (seasons) => {
    if (!seasons.length) return [];
    const sorted = seasons.slice().sort((a, b) => a.season.localeCompare(b.season));
    const now = sorted[sorted.length - 1], last = sorted[sorted.length - 2];
    const ppg = (r) => Math.round((Number(r.points) / Number(r.played)) * 100) / 100;
    return [{
      season: now.season, division: now.division, status: now.status, as_of: now.as_of || null,
      position: Number(now.position), played: Number(now.played), points: Number(now.points),
      goals_for: Number(now.goals_for), goals_against: Number(now.goals_against),
      record: `${now.won}-${now.drawn}-${now.lost}`, ppg: ppg(now),
      last_season_position: last ? Number(last.position) : null,
      last_season_ppg: last ? ppg(last) : null
    }];
  }
});

dash.calc('fox_league_record', {
  title: 'the current manager league record at Novara',
  description: 'League games summed across every season in the league records.',
  inputs: ['league_seasons'],
  fn: (seasons) => {
    const sum = (k) => seasons.reduce((s, r) => s + Number(r[k]), 0);
    const played = sum('played'), won = sum('won');
    return [{ played, won, drawn: sum('drawn'), lost: sum('lost'), win_pct: played ? Math.round((won / played) * 100) : null }];
  }
});

dash.calc('transfer_totals', {
  title: 'Transfer fees in and out',
  description: 'Sums of logged fees: received for players leaving, paid for players arriving.',
  inputs: ['transfers'],
  fn: (moves) => {
    const fee = (r) => Number(r.fee_gbp) || 0;
    const outs = moves.filter((r) => r.direction === 'Out'), ins = moves.filter((r) => r.direction === 'In');
    return [{ fees_received: outs.reduce((s, r) => s + fee(r), 0), players_out: outs.length, fees_paid: ins.reduce((s, r) => s + fee(r), 0), players_in: ins.length }];
  }
});

dash.calc('match_summary', {
  title: 'Serie B results this season',
  description: 'Record, goals and average xG across the logged league matches (cup games left out). Averages count only matches where that xG was recorded.',
  inputs: ['match_log'],
  fn: (all) => {
    const cur = all.reduce((s, r) => (String(r.season || '') > s ? String(r.season) : s), '');
    const matches = all.filter((m) => String(m.season || '') === cur && !/Cup|Coppa|Super|Play-?off/i.test(m.competition || ''));
    const n = (x) => (x === null || x === '' || x === undefined ? null : Number(x));
    const count = (r) => matches.filter((m) => m.result === r).length;
    const sum = (k) => matches.reduce((s, m) => s + (n(m[k]) || 0), 0);
    const avg = (k) => { const v = matches.map((m) => n(m[k])).filter((x) => x !== null); return v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 100) / 100 : null; };
    const won = count('W'), drawn = count('D'), lost = count('L');
    return [{ played: matches.length, won, drawn, lost, record: `${won}-${drawn}-${lost}`, points: won * 3 + drawn, goals_for: sum('goals_for'), goals_against: sum('goals_against'), xg_for_avg: avg('xg_for'), xg_against_avg: avg('xg_against') }];
  }
});

dash.calc('kpis', {
  title: 'Season headline figures',
  description: 'Totals and leaders from the latest snapshot. Best rating counts players with 900 or more minutes.',
  inputs: ['season_now'],
  fn: (players) => {
    if (!players.length) return [];
    const top = (key) => players.slice().sort((a, b) => (b[key] - a[key]) || (b.minutes - a.minutes))[0];
    const scorer = top('goals');
    const assister = top('assists');
    const rated = players.filter((p) => p.minutes >= 900 && p.avg_rating !== null).sort((a, b) => b.avg_rating - a.avg_rating)[0];
    const used = top('minutes');
    return [{
      season: players[0].season, snapshot: players[0].snapshot, snapshot_date: players[0].snapshot_date,
      goals_total: players.reduce((s, p) => s + p.goals, 0),
      top_scorer: scorer.player, top_scorer_goals: scorer.goals, top_scorer_apps: scorer.apps, top_scorer_rating: scorer.avg_rating, top_scorer_position: scorer.position,
      top_assister: assister.player, top_assists: assister.assists,
      best_rated: rated ? rated.player : null, best_rating: rated ? rated.avg_rating : null,
      most_used: used.player, most_used_win_pct: used.game_win_pct
    }];
  }
});

// ---------- Helpers ----------
window.NV = window.NV || {};
const NV = window.NV;
NV.ord = (n) => { const v = n % 100; return n + ((v > 10 && v < 14) ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th')); };
NV.gbp = (n) => (n >= 1e6 ? '£' + d3.format('.3~')(n / 1e6) + 'M' : n >= 1e3 ? '£' + d3.format('.3~')(n / 1e3) + 'K' : '£' + n);
NV.num = (x) => (x === null || x === '' || x === undefined ? null : Number(x));
NV.date = (s, f) => (s ? d3.utcFormat(f || '%-d %b %Y')(new Date(s + 'T00:00:00Z')) : null);
NV.el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined && text !== null) e.textContent = String(text); return e; };
NV.color = { accent: '#4da3ff', against: '#5a6b86', win: '#5cc98a', draw: '#8fb3e0', loss: '#f08a8a', grid: '#22344f', muted: '#8fa0b8', era: '#22365a', white: '#ffffff' };
NV.thisSeason = (rows) => { const cur = rows.reduce((s, r) => (String(r.season || '') > s ? String(r.season) : s), ''); return rows.filter((r) => String(r.season || '') === cur); };
// Links to the detail pages: pressing the element opens match, player, season or opponent
NV.slug = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
NV.matchKey = (r) => r.date || `${String(r.season).replace('/', '-')}-no${r.match_no}`;
NV.link = (e, kind, key, label) => { e.setAttribute('data-open', `${kind}:${key}`); e.setAttribute('tabindex', '0'); e.classList.add('nv-go'); if (!/^(TR|LI)$/.test(e.tagName)) { e.setAttribute('role', 'button'); if (label) e.setAttribute('aria-label', label); } return e; };
NV.failed = (el, d, what) => { if (d.status === 'error') el.append(NV.el('p', 'nv-empty', `${what} didn't load.`)); };

// Text drawings fed by one-row sources
const fmt2 = d3.format('.2f');
const TEXT = {
  kpis: {
    season: (k) => k.season, snapdate: (k) => NV.date(k.snapshot_date),
    sp_last: (k) => k.top_scorer.split(' ').slice(1).join(' ') || k.top_scorer,
    sp_first: (k) => (k.top_scorer.includes(' ') ? k.top_scorer.split(' ')[0] : ''),
    sp_goals: (k) => k.top_scorer_goals, sp_ghost: (k) => k.top_scorer_goals,
    sp_apps: (k) => k.top_scorer_apps, sp_rating: (k) => (k.top_scorer_rating === null ? '—' : fmt2(k.top_scorer_rating)),
    sp_pos: (k) => k.top_scorer_position
  },
  league_now: {
    l_pos: (k) => NV.ord(k.position), l_pos_s: (k) => (k.last_season_position ? `${k.division} · finished ${NV.ord(k.last_season_position)} last season` : k.division),
    l_pts: (k) => k.points, l_ppg: (k) => fmt2(k.ppg), l_ppg_last: (k) => (k.last_season_ppg === null ? '—' : fmt2(k.last_season_ppg)),
    l_rec: (k) => k.record, l_gf: (k) => k.goals_for, l_ga: (k) => k.goals_against, l_asof: (k) => NV.date(k.as_of) || `${k.played}-game`
  },
  fox_league_record: { m_p: (k) => k.played, m_w: (k) => k.won, m_d: (k) => k.drawn, m_l: (k) => k.lost, m_wp: (k) => k.win_pct },
  match_summary: {
    ms_rec: (k) => k.record, ms_pld: (k) => k.played, ms_pts: (k) => k.points, ms_gf: (k) => k.goals_for, ms_ga: (k) => k.goals_against,
    ms_xgf: (k) => (k.xg_for_avg === null ? '—' : fmt2(k.xg_for_avg)), ms_xga: (k) => (k.xg_against_avg === null ? '—' : fmt2(k.xg_against_avg))
  },
  manager_record: {
    mr_p: (k) => k.games, mr_w: (k) => k.won, mr_d: (k) => k.drawn, mr_l: (k) => k.lost, mr_wp: (k) => k.win_pct,
    mr_gf: (k) => k.goals_for, mr_ga: (k) => k.goals_against, mr_gd: (k) => (Number(k.goal_diff) > 0 ? '+' + k.goal_diff : k.goal_diff),
    mr_days: (k) => d3.format(',')(Number(k.days_in_charge)), mr_asof: (k) => NV.date(k.as_of),
    mr_promo: (k) => k.promotions, mr_rel: (k) => k.relegations, mr_cups: (k) => k.cups, mr_titles: (k) => k.league_titles,
    mr_bought: (k) => k.players_bought, mr_bought_v: (k) => NV.gbp(Number(k.bought_value_gbp)),
    mr_sold: (k) => k.players_sold, mr_sold_v: (k) => NV.gbp(Number(k.sold_value_gbp)),
    mr_rel_p: (k) => k.players_released, mr_agent: (k) => NV.gbp(Number(k.agent_fees_gbp)),
    mr_hi_out: (k) => `${NV.gbp(Number(k.highest_fee_spent_gbp))} · ${k.highest_fee_spent_player}, ${NV.date(k.highest_fee_spent_date, '%-d %b %Y')}`,
    mr_hi_in: (k) => `${NV.gbp(Number(k.highest_fee_received_gbp))} · ${k.highest_fee_received_player}, ${NV.date(k.highest_fee_received_date, '%-d %b %Y')}`
  },
  transfer_totals: { tr_out: (k) => NV.gbp(k.fees_received), tr_out_n: (k) => k.players_out, tr_in: (k) => NV.gbp(k.fees_paid), tr_in_n: (k) => k.players_in }
};
Object.entries(TEXT).forEach(([src, fns]) => Object.keys(fns).forEach((name) => {
  dash.draw(name, (el) => {
    const d = dash.data(src);
    if (d.status === 'loading') { el.classList.add('dash-skeleton'); return; }
    el.classList.remove('dash-skeleton');
    const v = d.status === 'ok' && d.data && d.data[0] ? fns[name](d.data[0]) : '—';
    el.textContent = v === null || v === undefined ? '—' : String(v);
  });
}));

dash.draw('mr_bar', (el) => {
  const d = dash.data('manager_record');
  el.replaceChildren();
  if (d.status !== 'ok' || !d.data[0]) return;
  const k = d.data[0];
  [[k.won, NV.color.win], [k.drawn, NV.color.draw], [k.lost, NV.color.loss]].forEach(([v, c]) => {
    const s = NV.el('span'); s.style.flex = String(Number(v)); s.style.background = c; el.append(s);
  });
});

dash.draw('m_bar', (el) => {
  const d = dash.data('fox_league_record');
  el.replaceChildren();
  if (d.status !== 'ok' || !d.data[0]) return;
  const k = d.data[0];
  [[k.won, NV.color.win], [k.drawn, NV.color.draw], [k.lost, NV.color.loss]].forEach(([v, c]) => {
    const s = NV.el('span'); s.style.flex = String(v); s.style.background = c; el.append(s);
  });
});

// ---------- Overview ----------
const latestMatch = () => {
  const d = dash.data('match_log');
  if (d.status !== 'ok' || !d.data.length) return null;
  return NV.thisSeason(d.data).slice().sort((a, b) => Number(b.match_no) - Number(a.match_no))[0];
};
const headline = (r) => {
  const gf = NV.num(r.goals_for), ga = NV.num(r.goals_against), home = r.venue === 'Home';
  if (gf === null) return r.result === 'W' ? `Win over ${r.opponent}` : r.result === 'D' ? `Draw with ${r.opponent}` : `Defeat to ${r.opponent}`;
  const score = `${Math.max(gf, ga)}–${Math.min(gf, ga)}`;
  if (r.result === 'W') return gf - ga >= 3 ? `Novara run riot, ${score} against ${r.opponent}` : `Novara beat ${r.opponent} ${score}`;
  if (r.result === 'D') return gf === 0 ? `Stalemate ${home ? 'at home to' : 'away at'} ${r.opponent}` : `${r.opponent} held ${score}`;
  return ga - gf >= 3 ? `Heavy defeat ${home ? 'at home to' : 'at'} ${r.opponent}` : `${r.opponent} edge it ${score}`;
};
dash.draw('gz_head', (el) => { const r = latestMatch(); el.textContent = r ? headline(r) : '—'; });
dash.draw('gz_date', (el) => { const r = latestMatch(); el.textContent = r ? (NV.date(r.date) || `Match ${r.match_no} · ${r.season}`) : '—'; });
dash.draw('gz_body', (el) => {
  const r = latestMatch();
  if (!r) { el.textContent = '—'; return; }
  const gf = NV.num(r.goals_for), ga = NV.num(r.goals_against);
  const score = gf === null ? '' : (r.venue === 'Home' ? `Novara ${gf}–${ga} ${r.opponent}` : `${r.opponent} ${ga}–${gf} Novara`);
  const xg = NV.num(r.xg_for) !== null && NV.num(r.xg_against) !== null ? ` The xG read ${fmt2(NV.num(r.xg_for))} to ${fmt2(NV.num(r.xg_against))}.` : '';
  el.textContent = `${score}${score ? '.' : ''}${xg}${r.notes ? ' ' + r.notes + '.' : ''}`.trim();
});
dash.draw('gz_foot', (el) => { const r = latestMatch(); el.textContent = r ? `${r.competition || 'Serie B'} · ${r.venue || 'venue not recorded'}` : '—'; });

const matchCard = (r) => {
  const c = NV.link(NV.el('div', `nv-mc is-${r.result}`), 'match', NV.matchKey(r), `${r.opponent}, full match`);
  const h = NV.el('div', 'nv-mc-h');
  h.append(NV.el('span', null, r.competition || 'Serie B'), NV.el('span', null, NV.date(r.date, '%-d %b %Y') || `Match ${r.match_no}`));
  c.append(h);
  const us = { name: 'Novara', g: r.goals_for, us: true, badge: 'NOV' };
  const them = { name: r.opponent, g: r.goals_against, us: false, badge: r.opponent.replace(/[^A-Za-zÀ-ž ]/g, '').split(' ').map((w) => w[0]).join('').slice(0, 3).toUpperCase() };
  (r.venue === 'Away' ? [them, us] : [us, them]).forEach((t) => {
    const row = NV.el('div', 'nv-mc-row' + (t.us ? ' is-us' : ''));
    row.append(NV.el('span', 'nv-mc-badge', t.badge), NV.el('span', 'nv-mc-team', t.name), NV.el('span', 'nv-mc-score', t.g === null || t.g === '' ? '?' : t.g));
    c.append(row);
  });
  return c;
};
dash.draw('recent', (el) => {
  const d = dash.data('match_log');
  el.replaceChildren();
  if (d.status !== 'ok') { NV.failed(el, d, 'The match log'); return; }
  NV.thisSeason(d.data).slice().sort((a, b) => Number(b.match_no) - Number(a.match_no)).slice(0, 4).forEach((r) => el.append(matchCard(r)));
});

dash.draw('honours', (ul) => {
  const d = dash.data('league_history');
  ul.replaceChildren();
  if (d.status !== 'ok') return;
  d.data.filter((r) => r.manager === 'the current manager' && /Promoted/.test(r.outcome)).forEach((r) => {
    const li = NV.link(NV.el('li'), 'season', r.season.replace('/', '-'));
    const mid = NV.el('div'); mid.append(NV.el('b', null, `Promotion from ${r.division}`), NV.el('small', null, `${r.season} · ${r.outcome}`));
    li.append(NV.el('span', 'nv-li-ico', '🏆'), mid, NV.el('span'));
    ul.append(li);
  });
});

const transferRows = (rows) => rows.slice().sort((a, b) => b.season.localeCompare(a.season) || String(b.date || '').localeCompare(String(a.date || '')));
const feeText = (r) => {
  let fee = r.fee_gbp === null || r.fee_gbp === '' ? (/Loan/.test(r.type) ? 'Loan' : '—') : (Number(r.fee_gbp) === 0 ? 'Free' : NV.gbp(Number(r.fee_gbp)));
  if (r.fee_max_gbp) fee += ` (up to ${NV.gbp(Number(r.fee_max_gbp))})`;
  return fee;
};
dash.draw('tr_recent', (ul) => {
  const d = dash.data('transfers');
  ul.replaceChildren();
  if (d.status !== 'ok') return;
  transferRows(d.data).slice(0, 4).forEach((r) => {
    const out = r.direction === 'Out';
    const li = NV.link(NV.el('li'), 'player', NV.slug(r.player));
    const mid = NV.el('div'); mid.append(NV.el('b', null, r.player), NV.el('small', null, `${out ? 'To' : 'From'} ${r.club}${r.date ? ' · ' + NV.date(r.date, '%-d %b') : ''}`));
    li.append(NV.el('span', 'nv-li-ico' + (out ? ' is-out' : ''), out ? '↗' : '↙'), mid, NV.el('span', 'nv-li-r', feeText(r)));
    ul.append(li);
  });
});

// ---------- Squad ----------
NV.posFilter = NV.posFilter || 'ALL';
dash.draw('cards', (el) => {
  const d = dash.data('squad_cards');
  el.replaceChildren();
  if (d.status !== 'ok') { NV.failed(el, d, 'The squad'); return; }
  const rows = d.data.filter((p) => NV.posFilter === 'ALL' || p.line === NV.posFilter);
  if (!rows.length) { el.append(NV.el('p', 'nv-empty', 'No players in this group.')); return; }
  rows.forEach((p) => {
    const c = NV.link(NV.el('article', 'nv-pc' + (p.left_to ? ' is-left' : '')), 'player', NV.slug(p.player), p.player);
    const h = NV.el('div', 'nv-pc-h'); h.append(NV.el('b', null, p.position), NV.el('span', null, p.left_to ? `${p.left_type} · ${p.left_to}` : 'First team')); c.append(h);
    const parts = p.player.split(' ');
    const nm = NV.el('div', 'nv-pc-name');
    const ghost = NV.el('span', 'nv-pc-ghost', p.apps); ghost.setAttribute('aria-hidden', 'true');
    nm.append(ghost, NV.el('p', 'nv-pc-first', parts.length > 1 ? parts[0] : ' '), NV.el('p', 'nv-pc-last', parts.length > 1 ? parts.slice(1).join(' ') : parts[0]),
      NV.el('p', 'nv-pc-meta', `${d3.format(',')(p.minutes)} minutes · ${p.game_win_pct}% games won`));
    c.append(nm);
    const st = NV.el('div', 'nv-pc-stats');
    [[p.apps, 'Apps'], [p.goals, 'Goals'], [p.assists, 'Assists'], [p.avg_rating === null ? '—' : fmt2(p.avg_rating), 'Rating']].forEach(([v, l]) => {
      const s = NV.el('div'); s.append(NV.el('b', null, v), NV.el('small', null, l)); st.append(s);
    });
    c.append(st);
    const at = NV.el('div', 'nv-pc-attrs');
    [[p.line === 'GK' ? 'Goalkeep' : 'Technical', p.tech_or_gk], ['Mental', p.mental], ['Physical', p.physical]].forEach(([l, v]) => {
      const b = NV.el('div', 'nv-bar'); const i = NV.el('i'); const em = NV.el('em'); em.style.width = v === null ? '0' : `${(v / 20) * 100}%`; i.append(em);
      b.append(NV.el('span', null, l), i, NV.el('b', null, v === null ? '—' : d3.format('.1f')(v))); at.append(b);
    });
    c.append(at);
    el.append(c);
  });
});

dash.draw('contrib', (el) => {
  const d = dash.data('season_now');
  el.replaceChildren();
  if (d.status !== 'ok') { NV.failed(el, d, 'Season stats'); return; }
  const rows = d.data.filter((r) => r.goal_contributions > 0).sort((a, b) => (b.goal_contributions - a.goal_contributions) || (b.goals - a.goals) || (b.minutes - a.minutes));
  if (!rows.length) { el.append(NV.el('p', 'nv-empty', 'No goals or assists yet.')); return; }
  const W = el.clientWidth || 600, bar = 18, gap = 9, H = rows.length * (bar + gap) + 6;
  const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('height', H).attr('role', 'img').attr('aria-label', 'Goals and assists per player this season');
  const probe = svg.append('text'); let lw = 0; rows.forEach((r) => { probe.text(r.player); lw = Math.max(lw, probe.node().getComputedTextLength()); }); probe.remove();
  const left = Math.min(lw + 12, W * 0.45);
  const x = d3.scaleLinear().domain([0, d3.max(rows, (r) => r.goal_contributions)]).range([left, W - 28]);
  const g = svg.selectAll('g.r').data(rows).join('g').attr('data-open', (r) => `player:${NV.slug(r.player)}`).style('cursor', 'pointer').attr('transform', (r, i) => `translate(0,${i * (bar + gap)})`);
  g.append('text').attr('x', left - 8).attr('y', bar / 2).attr('text-anchor', 'end').attr('dominant-baseline', 'middle').style('fill', NV.color.white).text((r) => r.player);
  g.append('rect').attr('x', left).attr('height', bar).attr('width', (r) => x(r.goals) - left).style('fill', NV.color.accent);
  g.append('rect').attr('x', (r) => x(r.goals)).attr('height', bar).attr('width', (r) => x(r.goals + r.assists) - x(r.goals)).style('fill', NV.color.white);
  g.append('text').attr('x', (r) => x(r.goal_contributions) + 6).attr('y', bar / 2).attr('dominant-baseline', 'middle').text((r) => `${r.goals}+${r.assists}`);
});

window.NV_SORT = window.NV_SORT || { key: 'minutes', dir: -1 };
dash.draw('squad', {
  mount: (tb) => {
    const table = tb.closest('table');
    const ths = table ? table.querySelectorAll('th[data-k]') : [];
    ths.forEach((th) => th.addEventListener('click', () => {
      const k = th.getAttribute('data-k'), s = window.NV_SORT;
      s.dir = s.key === k ? -s.dir : (k === 'player' || k === 'position' ? 1 : -1); s.key = k; dash.draw('squad');
    }));
    return { ths };
  },
  update: (tb, made) => {
    const d = dash.data('season_now');
    tb.replaceChildren();
    if (d.status !== 'ok') return;
    const { key, dir } = window.NV_SORT;
    made.ths.forEach((th) => { if (th.getAttribute('data-k') === key) th.setAttribute('aria-sort', dir < 0 ? 'descending' : 'ascending'); else th.removeAttribute('aria-sort'); });
    const rows = d.data.slice().sort((a, b) => { const va = a[key], vb = b[key]; if (va === null && vb === null) return 0; if (va === null) return 1; if (vb === null) return -1; return (typeof va === 'string' ? va.localeCompare(vb) : va - vb) * dir; });
    const f1 = d3.format('.1f'), fc = d3.format(',');
    rows.forEach((r) => {
      const tr = NV.link(NV.el('tr'), 'player', NV.slug(r.player));
      [[r.player, ''], [r.position, 'nv-l'], [r.apps, ''], [r.sub_apps, ''], [fc(r.minutes), ''], [r.goals, ''], [r.assists, ''], [r.avg_rating === null ? '—' : fmt2(r.avg_rating), ''], [r.pom, ''], [r.game_win_pct, ''],
        [r.tech_or_gk === null ? '—' : f1(r.tech_or_gk), ''], [r.mental === null ? '—' : f1(r.mental), ''], [r.physical === null ? '—' : f1(r.physical), '']]
        .forEach(([v, c]) => tr.append(NV.el('td', c || null, v)));
      tb.append(tr);
    });
  }
});

dash.draw('next_label', (el) => {
  const d = dash.data('squad_next');
  el.textContent = d.status === 'ok' && d.data[0] ? d.data[0].export_label : '—';
});
dash.draw('nextrows', (tb) => {
  const d = dash.data('squad_next');
  tb.replaceChildren();
  if (d.status !== 'ok') return;
  const f1 = d3.format('.1f');
  d.data.forEach((r) => {
    const tr = NV.link(NV.el('tr', r.status === 'New' ? 'is-current' : null), 'player', NV.slug(r.player));
    tr.setAttribute('data-key', encodeURIComponent(r.player));
    const ch = r.change === null ? '—' : (r.change > 0 ? '+' + r.change : String(r.change));
    [[r.player, 'nv-l'], [r.slot, 'nv-l'], [r.status, 'nv-l'], [r.last_position || '—', 'nv-l'],
      [r.tech_or_gk === null ? '—' : f1(r.tech_or_gk)], [r.mental === null ? '—' : f1(r.mental)], [r.physical === null ? '—' : f1(r.physical)], [ch]]
      .forEach(([v, c]) => tr.append(NV.el('td', c || null, v)));
    tb.append(tr);
  });
});

// ---------- Matches ----------
dash.draw('xgchart', (el) => {
  const d = dash.data('match_log');
  el.replaceChildren();
  if (d.status !== 'ok') { NV.failed(el, d, 'The match log'); return; }
  const rows = NV.thisSeason(d.data).map((r) => ({ ...r, no: Number(r.match_no), xf: NV.num(r.xg_for), xa: NV.num(r.xg_against) })).sort((a, b) => a.no - b.no);
  const W = el.clientWidth || 600, H = 260, m = { top: 24, right: 6, bottom: 24, left: 32 };
  const x = d3.scaleBand().domain(rows.map((r) => r.no)).range([m.left, W - m.right]).padding(0.25);
  const xi = d3.scaleBand().domain(['f', 'a']).range([0, x.bandwidth()]).padding(0.08);
  const ymax = d3.max(rows, (r) => Math.max(r.xf || 0, r.xa || 0)) || 1;
  const y = d3.scaleLinear().domain([0, ymax * 1.1]).nice().range([H - m.bottom, m.top]);
  const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('height', H).attr('role', 'img').attr('aria-label', 'Expected goals for and against in each logged match, with the result above each pair');
  svg.append('g').attr('transform', `translate(${m.left},0)`).call(d3.axisLeft(y).ticks(4).tickSize(-(W - m.left - m.right)))
    .call((g) => g.select('.domain').remove()).call((g) => g.selectAll('line').style('stroke', NV.color.grid));
  const every = W < 480 ? 3 : W < 760 ? 2 : 1;
  svg.append('g').attr('transform', `translate(0,${H - m.bottom + 4})`).call(d3.axisBottom(x).tickSize(0).tickFormat((v, i) => (i % every === 0 ? v : ''))).call((g) => g.select('.domain').remove());
  const g = svg.selectAll('g.m').data(rows).join('g').attr('class', 'm').attr('data-open', (r) => `match:${NV.matchKey(r)}`).style('cursor', 'pointer').attr('transform', (r) => `translate(${x(r.no)},0)`);
  g.filter((r) => r.xf !== null).append('rect').attr('x', xi('f')).attr('width', xi.bandwidth()).attr('y', (r) => y(r.xf)).attr('height', (r) => y(0) - y(r.xf)).style('fill', NV.color.accent);
  g.filter((r) => r.xa !== null).append('rect').attr('x', xi('a')).attr('width', xi.bandwidth()).attr('y', (r) => y(r.xa)).attr('height', (r) => y(0) - y(r.xa)).style('fill', NV.color.against);
  g.append('text').attr('x', x.bandwidth() / 2).attr('y', m.top - 10).attr('text-anchor', 'middle').style('font-weight', 700)
    .style('fill', (r) => (r.result === 'W' ? NV.color.win : r.result === 'L' ? NV.color.loss : NV.color.draw)).text((r) => r.result);
  const tip = NV.el('div', 'nv-tip'); tip.hidden = true; el.append(tip);
  g.append('rect').attr('x', -x.step() * x.paddingInner() / 2).attr('y', 0).attr('width', x.step()).attr('height', H - m.bottom).style('fill', 'transparent')
    .on('pointerenter pointermove', (e, r) => {
      tip.replaceChildren();
      const score = NV.num(r.goals_for) === null ? r.result : `${r.result} ${r.goals_for}-${r.goals_against}`;
      tip.append(NV.el('b', null, `${r.no}. ${r.opponent}${r.venue ? ' (' + r.venue.toLowerCase() + ')' : ''}: ${score}`),
        NV.el('div', null, `xG ${r.xf === null ? '—' : r.xf.toFixed(2)} for, ${r.xa === null ? '—' : r.xa.toFixed(2)} against`));
      if (r.notes) tip.append(NV.el('div', null, r.notes));
      tip.hidden = false;
      const tw = tip.offsetWidth, cx = (x(r.no) + x.bandwidth() / 2) * el.clientWidth / W;
      tip.style.left = Math.max(0, Math.min(el.clientWidth - tw, cx - tw / 2)) + 'px'; tip.style.top = '-8px';
    })
    .on('pointerleave', () => { tip.hidden = true; });
});

dash.draw('matchlist', (el) => {
  const d = dash.data('match_log');
  el.replaceChildren();
  if (d.status !== 'ok') { NV.failed(el, d, 'The match log'); return; }
  NV.thisSeason(d.data).slice().sort((a, b) => Number(b.match_no) - Number(a.match_no)).forEach((r) => {
    const row = NV.link(NV.el('div', 'nv-ml'), 'match', NV.matchKey(r), `${r.opponent}, full match`);
    const dt = NV.el('div', 'nv-ml-date');
    if (r.date) dt.append(NV.el('b', null, NV.date(r.date, '%-d')), NV.el('small', null, NV.date(r.date, '%b %y')));
    else dt.append(NV.el('b', null, r.match_no), NV.el('small', null, 'Match'));
    const comp = NV.el('div', 'nv-ml-comp'); comp.append(NV.el('b', null, r.competition || 'Serie B'), NV.el('small', null, r.venue || 'Venue not recorded'));
    const us = { n: 'Novara', g: r.goals_for, us: true }, them = { n: r.opponent, g: r.goals_against, us: false };
    const order = r.venue === 'Away' ? [them, us] : [us, them];
    const teams = NV.el('div', 'nv-ml-teams'), score = NV.el('div', 'nv-ml-score');
    order.forEach((t) => { teams.append(NV.el('div', t.us ? 'is-us' : null, t.n)); score.append(NV.el('div', t.us ? 'is-us' : null, NV.num(t.g) === null ? '?' : t.g)); });
    const xg = NV.num(r.xg_for) !== null || NV.num(r.xg_against) !== null;
    if (xg) teams.append(NV.el('small', null, `xG ${NV.num(r.xg_for) === null ? '—' : fmt2(NV.num(r.xg_for))} – ${NV.num(r.xg_against) === null ? '—' : fmt2(NV.num(r.xg_against))}`));
    row.append(dt, comp, teams, score, NV.el('span', `nv-pill is-${r.result}`, r.result));
    if (r.notes) row.append(NV.el('div', 'nv-ml-note', r.notes));
    el.append(row);
  });
});

dash.draw('eventlist', (ol) => {
  const d = dash.data('season_events');
  ol.replaceChildren();
  if (d.status !== 'ok') return;
  NV.thisSeason(d.data).slice().sort((a, b) => Number(a.event_no) - Number(b.event_no)).forEach((r) => {
    const li = NV.el('li', `is-${r.type}`);
    li.append(NV.el('small', null, `${r.type} · ${r.when}`), document.createTextNode(r.detail));
    ol.append(li);
  });
});

// ---------- League ----------
dash.draw('league', (el) => {
  const d = dash.data('league_history');
  el.replaceChildren();
  if (d.status !== 'ok') { NV.failed(el, d, 'League history'); return; }
  const rows = d.data.map((r) => ({ ...r, tier: +r.tier, pos: +r.est_position, rank: (+r.tier - 1) * 20 + (+r.est_position) }));
  const W = el.clientWidth || 600, H = 300, m = { top: 12, right: 12, bottom: 28, left: 64 };
  const x = d3.scalePoint().domain(rows.map((r) => r.season)).range([m.left, W - m.right]).padding(0.3);
  const y = d3.scaleLinear().domain([0.5, 80.5]).range([m.top, H - m.bottom]);
  const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('height', H).attr('role', 'img').attr('aria-label', 'Novara league tier and finishing position by season since 2009/10');
  const fox = rows.filter((r) => r.manager === 'the current manager');
  if (fox.length) { const x0 = x(fox[0].season) - x.step() / 2; svg.append('rect').attr('x', x0).attr('y', m.top).attr('width', W - m.right - x0).attr('height', H - m.top - m.bottom).style('fill', NV.color.era); }
  [20.5, 40.5, 60.5].forEach((b) => svg.append('line').attr('x1', m.left).attr('x2', W - m.right).attr('y1', y(b)).attr('y2', y(b)).style('stroke', NV.color.grid));
  ['Serie A', 'Serie B', 'Serie C', 'Serie D'].forEach((t, i) => svg.append('text').attr('x', m.left - 8).attr('y', y(i * 20 + 10.5)).attr('text-anchor', 'end').attr('dominant-baseline', 'middle').style('font-family', 'var(--head)').style('font-size', '13px').style('fill', NV.color.white).text(t));
  const every = W < 520 ? 4 : W < 800 ? 2 : 1;
  svg.append('g').attr('transform', `translate(0,${H - m.bottom + 6})`).call(d3.axisBottom(x).tickSize(0).tickFormat((s, i) => (i % every === 0 ? s.slice(2) : ''))).call((g) => g.select('.domain').remove());
  const line = d3.line().x((r) => x(r.season)).y((r) => y(r.rank));
  svg.append('path').datum(rows).attr('d', line).style('fill', 'none').style('stroke', '#4a5d7d').style('stroke-width', 1.5);
  if (fox.length) { const idx = rows.indexOf(fox[0]); svg.append('path').datum(rows.slice(Math.max(0, idx - 1))).attr('d', line).style('fill', 'none').style('stroke', NV.color.accent).style('stroke-width', 2.5); }
  const colorOf = (r) => (/Promoted/.test(r.outcome) ? NV.color.win : /Relegated/.test(r.outcome) ? NV.color.loss : (r.manager === 'the current manager' ? NV.color.accent : '#6b7d9b'));
  svg.selectAll('circle').data(rows).join('circle').attr('cx', (r) => x(r.season)).attr('cy', (r) => y(r.rank)).attr('r', (r) => (r.outcome ? 5.5 : 3.5)).style('fill', colorOf).style('stroke', '#0b1423').style('stroke-width', 1.5);
  const tip = NV.el('div', 'nv-tip'); tip.hidden = true; el.append(tip);
  svg.selectAll('rect.hit').data(rows).join('rect').attr('class', 'hit').attr('data-open', (r) => (r.manager === 'the current manager' ? `season:${r.season.replace('/', '-')}` : null)).style('cursor', (r) => (r.manager === 'the current manager' ? 'pointer' : null)).attr('x', (r) => x(r.season) - x.step() / 2).attr('y', m.top).attr('width', x.step()).attr('height', H - m.top - m.bottom).style('fill', 'transparent')
    .on('pointerenter pointermove', (e, r) => {
      tip.replaceChildren();
      tip.append(NV.el('b', null, r.season), NV.el('div', null, `${r.division}, ${r.position_source === 'League table' ? '' : 'about '}${NV.ord(r.pos)}`));
      const extra = [r.outcome, r.manager === 'the current manager' ? 'the current manager' : ''].filter(Boolean).join(' · ');
      if (extra) tip.append(NV.el('div', null, extra));
      tip.hidden = false;
      const tw = tip.offsetWidth, px = x(r.season) * el.clientWidth / W;
      tip.style.left = Math.max(0, Math.min(el.clientWidth - tw, px - tw / 2)) + 'px';
      tip.style.top = Math.max(0, y(r.rank) - tip.offsetHeight - 12) + 'px';
    })
    .on('pointerleave', () => { tip.hidden = true; });
});

dash.draw('foxrows', (tb) => {
  const d = dash.data('league_seasons');
  tb.replaceChildren();
  if (d.status !== 'ok') return;
  d.data.slice().sort((a, b) => b.season.localeCompare(a.season)).forEach((r) => {
    const tr = NV.link(NV.el('tr', r.status === 'In progress' ? 'is-current' : null), 'season', r.season.replace('/', '-'));
    const gd = Number(r.goal_diff);
    [[r.season], [r.division, 'nv-l'], [r.position], [r.played], [r.won], [r.drawn], [r.lost], [r.goals_for], [r.goals_against], [gd > 0 ? '+' + gd : String(gd)], [r.points], [r.status === 'In progress' ? 'In progress' : (r.outcome || '—'), 'nv-l']]
      .forEach(([v, c]) => tr.append(NV.el('td', c || null, v)));
    tb.append(tr);
  });
});

// ---------- Transfers ----------
dash.draw('transferrows', (tb) => {
  const d = dash.data('transfers');
  tb.replaceChildren();
  if (d.status !== 'ok') return;
  transferRows(d.data).forEach((r) => {
    const tr = NV.link(NV.el('tr'), 'player', NV.slug(r.player));
    tr.setAttribute('data-key', [r.player, r.season, r.direction].map(encodeURIComponent).join(','));
    [[r.season], [NV.date(r.date) || '—', 'nv-l'], [r.player, 'nv-l'], [r.direction, 'nv-l'], [r.club_country ? `${r.club} (${r.club_country})` : r.club, 'nv-l'], [r.club_division || '—', 'nv-l'], [r.type, 'nv-l'], [feeText(r)]]
      .forEach(([v, c]) => tr.append(NV.el('td', c || null, v)));
    tb.append(tr);
  });
});

dash.draw('careerrows', (tb) => {
  const d = dash.data('player_careers');
  tb.replaceChildren();
  if (d.status !== 'ok') return;
  d.data.slice().sort((a, b) => a.player.localeCompare(b.player) || a.season.localeCompare(b.season)).forEach((r) => {
    const tr = NV.link(NV.el('tr'), 'player', NV.slug(r.player));
    tr.setAttribute('data-key', [r.player, r.season].map(encodeURIComponent).join(','));
    [[r.player, 'nv-l'], [r.season], [r.joined_as || '—', 'nv-l'], [r.apps], [r.goals], [r.assists], [r.pom], [fmt2(Number(r.avg_rating))]].forEach(([v, c]) => tr.append(NV.el('td', c || null, v)));
    tb.append(tr);
  });
});

// ---------- Tabs, filters, print ----------
(() => {
  const ids = ['overview', 'squad', 'matches', 'league', 'transfers', 'scouting', 'manager'];
  const show = (id, link) => {
    if (!ids.includes(id)) id = 'overview';
    ids.forEach((s) => document.querySelectorAll('#' + s).forEach((sec) => { sec.hidden = s !== id; }));
    document.querySelectorAll('.nv-tab').forEach((b) => { b.classList.toggle('is-on', b.getAttribute('data-tab') === id); b.setAttribute('aria-selected', b.getAttribute('data-tab') === id ? 'true' : 'false'); });
    if (link) dash.setLink(id);
  };
  document.querySelectorAll('.nv-tab').forEach((b) => b.addEventListener('click', () => show(b.getAttribute('data-tab'), true)));
  document.querySelectorAll('[data-goto]').forEach((b) => b.addEventListener('click', () => { show(b.getAttribute('data-goto'), true); const t = document.querySelector('.nv-tabs'); if (t) t.scrollIntoView({ block: 'start' }); }));
  document.querySelectorAll('.nv-chip').forEach((c) => c.addEventListener('click', () => {
    NV.posFilter = c.getAttribute('data-pos');
    document.querySelectorAll('.nv-chip').forEach((o) => o.classList.toggle('is-on', o === c));
    dash.draw('cards');
  }));
  const h = (location.hash || '').replace('#', '');
  if (ids.includes(h)) show(h, false);
  let before = null;
  window.addEventListener('beforeprint', () => { if (before === null) before = ids.find((s) => { const e = document.getElementById(s); return e && !e.hidden; }) || 'overview'; ids.forEach((s) => { const e = document.getElementById(s); if (e) e.hidden = false; }); });
  window.addEventListener('afterprint', () => { if (before !== null) { show(before, false); before = null; } });
})();
})();
