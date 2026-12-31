(() => {
// ---------- Squad history: every season's squad, and every player ----------
dash.calc('squad_seasons', {
  title: 'Squad by season',
  description: 'One row per player per season. Seasons with plugin or FM stats use the latest stats snapshot of that season, with players from that season\'s attribute exports added. Earlier seasons are worked out from the transfer history: a player counts from the season he arrived until the last season he was seen, and a loan counts for its own season only.',
  inputs: ['player_season_stats', 'squad_attributes', 'transfers', 'player_careers'],
  fn: (stats, attrs, transfers, careers) => {
    const norm = (s) => String(s || '').normalize('NFC').trim();
    const num = (x) => (x === null || x === undefined || x === '' ? null : Number(x));
    const months = { Jan: 1, Feb: 2, Mar: 3, Apr: 4, May: 5, Jun: 6, Jul: 7, Aug: 8, Sep: 9, Oct: 10, Nov: 11, Dec: 12 };
    const seasonOf = (y, m) => (m >= 7 ? `${y}/${String((y + 1) % 100).padStart(2, '0')}` : `${y - 1}/${String(y % 100).padStart(2, '0')}`);
    const labelSeason = (label) => {
      const s = String(label || '').match(/(\d{4}\/\d{2})/);
      if (s) return s[1];
      const d = String(label || '').match(/(\d{1,2}) ([A-Z][a-z]{2}) (\d{4})/);
      return d ? seasonOf(Number(d[3]), months[d[2]] || 1) : null;
    };
    const isPos = (p) => p && p !== '-' && !/^S\d+$/.test(p);
    const loanType = (t) => /^Loan/.test(String(t || ''));
    const known = {}; // season -> true when a squad list exists for it
    const rows = {};  // key season|player -> row
    const get = (season, player) => {
      const k = season + '|' + player;
      if (!rows[k]) rows[k] = { season, player, position: null, status: null, flags: {}, apps: null, starts: null, sub_apps: null, goals: null, assists: null, avg_rating: null, minutes: null, source: null };
      return rows[k];
    };
    // 1. Stats: the latest snapshot of each season, plus anyone only in an earlier snapshot of it
    const bySeason = d3.group(stats, (r) => r.season);
    bySeason.forEach((list, season) => {
      known[season] = true;
      const dates = Array.from(new Set(list.map((r) => r.snapshot_date))).sort();
      const latest = dates[dates.length - 1];
      dates.slice().reverse().forEach((dt) => list.filter((r) => r.snapshot_date === dt).forEach((r) => {
        const p = norm(r.player), row = get(season, p);
        if (row.source) return;
        const st = num(r.starts) || 0, sb = num(r.sub_apps) || 0;
        Object.assign(row, { position: r.position, starts: st, sub_apps: sb, apps: st + sb, goals: num(r.goals), assists: num(r.assists), avg_rating: num(r.avg_rating), minutes: num(r.minutes), source: `Season stats, ${r.snapshot || dt}` });
        if (dt !== latest) row.flags.gone = true;
      }));
    });
    // 2. Attribute exports: adds unused and loaned-out players
    const exp = d3.group(attrs, (r) => labelSeason(r.export_label));
    exp.forEach((list, season) => {
      if (!season) return;
      known[season] = true;
      const seqs = Array.from(new Set(list.map((r) => Number(r.export_seq)))).sort((a, b) => a - b);
      const last = seqs[seqs.length - 1];
      seqs.forEach((q) => list.filter((r) => Number(r.export_seq) === q).forEach((r) => {
        const p = norm(r.Player), row = get(season, p);
        if (isPos(r.Picked) && !row.position) row.position = r.Picked;
        if (q === last) { row.flags.inLast = true; if (r.Inf === 'Loan out') row.flags.loanOut = true; else delete row.flags.loanOut; if (r.Inf === 'Loan in') row.flags.loanIn = true; }
        else if (r.Inf === 'Loan out') row.flags.loanOutEarlier = true;
        if (!row.source) row.source = `Attribute export, ${r.export_label}`;
      }));
      list.forEach((r) => { const row = rows[season + '|' + norm(r.Player)]; if (row && !row.flags.inLast && row.source && /^Attribute/.test(row.source)) row.flags.gone = true; });
    });
    // 3. Transfers
    const tr = transfers.map((t) => ({ ...t, player: norm(t.player) }));
    tr.forEach((t) => {
      const row = get(t.season, t.player);
      if (t.direction === 'In') { if (loanType(t.type)) row.flags.loanIn = true; else row.flags.signed = true; row.flags.inDate = t.date; }
      else if (loanType(t.type)) row.flags.loanOutT = true;
      else row.flags.left = true;
      if (!row.source) row.source = 'Transfer history';
    });
    // 4. Former players' career pages fill stats for seasons without them
    careers.forEach((c) => {
      const row = get(c.season, norm(c.player));
      if (row.apps === null) Object.assign(row, { apps: num(c.apps), goals: num(c.goals), assists: num(c.assists), avg_rating: num(c.avg_rating), source: "Former player's career page" });
    });
    // 5. Fill seasons between sightings, where no squad list exists, for players Novara owned
    const allSeasons = Array.from(new Set(Object.values(rows).map((r) => r.season))).sort();
    const byPlayer = d3.group(Object.values(rows), (r) => r.player);
    byPlayer.forEach((list, player) => {
      list.sort((a, b) => a.season.localeCompare(b.season));
      for (let i = 0; i + 1 < list.length; i++) {
        const a = list[i], b = list[i + 1];
        if (a.flags.loanIn || a.flags.left || b.flags.loanIn || b.flags.signed) continue;
        allSeasons.filter((s) => s > a.season && s < b.season && !known[s]).forEach((s) => { const r = get(s, player); r.source = 'Worked out from the transfer history'; r.flags.inferred = true; });
      }
    });
    // Positions: fall back to the player's latest known one
    const lastPos = {};
    Object.values(rows).sort((a, b) => a.season.localeCompare(b.season)).forEach((r) => { if (r.position) lastPos[r.player] = r.position; });
    const firstPos = {};
    Object.values(rows).sort((a, b) => b.season.localeCompare(a.season)).forEach((r) => { if (r.position) firstPos[r.player] = r.position; });
    return Object.values(rows).map((r) => {
      const f = r.flags, bits = [];
      if (f.loanIn) bits.push('Loan in');
      if (f.signed) bits.push('Signed');
      if (f.loanOut || f.loanOutT || f.loanOutEarlier) bits.push('Loaned out');
      if (f.left || (f.gone && !(f.loanOut || f.loanOutT || f.loanOutEarlier))) bits.push('Left');
      if (!bits.length) bits.push(f.inferred ? 'In squad (from transfers)' : 'In squad');
      return { season: r.season, player: r.player, position: r.position || firstPos[r.player] || lastPos[r.player] || null, status: bits.join(', '),
        apps: r.apps, starts: r.starts, sub_apps: r.sub_apps, goals: r.goals, assists: r.assists, avg_rating: r.avg_rating, minutes: r.minutes, source: r.source };
    }).sort((a, b) => b.season.localeCompare(a.season) || (b.apps ?? -1) - (a.apps ?? -1) || a.player.localeCompare(b.player));
  }
});

dash.calc('player_register', {
  title: 'Every player under the current manager',
  description: 'One row per player who appears in any season\'s squad: seasons at Novara, how he arrived and left (from the transfer history), and totals from the seasons that have stats.',
  inputs: ['squad_seasons', 'transfers'],
  fn: (squads, transfers) => {
    const norm = (s) => String(s || '').normalize('NFC').trim();
    const loanType = (t) => /^Loan/.test(String(t || ''));
    const latest = squads.reduce((s, r) => (r.season > s ? r.season : s), '');
    const fee = (t) => (Number(t.fee_gbp) > 0 ? (Number(t.fee_gbp) >= 1e6 ? ` £${d3.format('.3~')(t.fee_gbp / 1e6)}M` : ` £${d3.format('.3~')(t.fee_gbp / 1e3)}K`) : '');
    const tByP = d3.group(transfers, (t) => norm(t.player));
    return Array.from(d3.group(squads, (r) => r.player), ([player, list]) => {
      list.sort((a, b) => a.season.localeCompare(b.season));
      const ts = (tByP.get(player) || []).slice().sort((a, b) => a.season.localeCompare(b.season) || String(a.date || '').localeCompare(String(b.date || '')));
      const ins = ts.filter((t) => t.direction === 'In'), outs = ts.filter((t) => t.direction === 'Out' && !loanType(t.type));
      const first = ins[0], lastOut = outs[outs.length - 1];
      const now = list.find((r) => r.season === latest);
      const lastIn = ins[ins.length - 1];
      let status = 'Left';
      if (now && !/Left/.test(now.status)) status = /Loaned out/.test(now.status) ? 'Out on loan' : /Loan in/.test(now.status) ? `On loan${lastIn && lastIn.club ? ' from ' + lastIn.club : ''}` : 'Current';
      const withStats = list.filter((r) => r.apps !== null);
      const sum = (k) => (withStats.length ? withStats.reduce((s, r) => s + (Number(r[k]) || 0), 0) : null);
      return {
        player, position: list[list.length - 1].position || list.find((r) => r.position)?.position || null, status,
        first_season: list[0].season, last_season: list[list.length - 1].season, seasons: list.length,
        joined: first ? `${first.club === 'Free agent' ? 'Free agent signing' : first.type + ' from ' + first.club}${fee(first)}${first.date ? ', ' + d3.utcFormat('%-d %b %Y')(new Date(first.date + 'T00:00:00Z')) : ''}` : 'No transfer record (youth or earlier)',
        left: status !== 'Left' ? null : lastOut ? `${lastOut.type} to ${lastOut.club}${fee(lastOut)}${lastOut.date ? ', ' + d3.utcFormat('%-d %b %Y')(new Date(lastOut.date + 'T00:00:00Z')) : ''}` : 'Not recorded',
        apps: sum('apps'), goals: sum('goals'), assists: sum('assists'), stat_seasons: withStats.length
      };
    }).sort((a, b) => (a.status === 'Left') - (b.status === 'Left') || b.last_season.localeCompare(a.last_season) || (b.apps ?? -1) - (a.apps ?? -1) || a.player.localeCompare(b.player));
  }
});

// ---------- Drawings ----------
window.NV = window.NV || {};
const NV = window.NV;
dash.draw('hist_season', (sel) => {
  const d = dash.data('squad_seasons');
  const seasons = d.status === 'ok' ? Array.from(new Set(d.data.map((r) => r.season))).sort().reverse() : [];
  sel.replaceChildren(...seasons.map((s) => new Option(s, s)));
  if (!seasons.includes(window.NV.histSeason)) window.NV.histSeason = seasons[0] || null;
  if (window.NV.histSeason) sel.value = window.NV.histSeason;
  sel.onchange = () => { window.NV.histSeason = sel.value; dash.draw('histrows'); dash.draw('hist_cov'); };
});
const histRows = () => { const d = dash.data('squad_seasons'); return d.status === 'ok' ? d.data.filter((r) => r.season === window.NV.histSeason) : []; };
dash.draw('hist_cov', (el) => {
  const d = dash.data('squad_seasons');
  if (d.status !== 'ok') { el.textContent = '—'; return; }
  const rows = histRows();
  const inferred = rows.some((r) => r.source === 'Transfer history' || /from transfers/.test(r.status)) && !rows.some((r) => /^(Season stats|Attribute)/.test(r.source || ''));
  el.textContent = inferred
    ? 'No squad list survives for this season, so it is worked out from the transfer history: players who arrived or left, and anyone owned before and after it. Players who were already at the club and never moved are missing, and there are no stats.'
    : 'From that season\'s stats snapshots and attribute exports, with transfers added. Stats are the latest snapshot of the season.';
});
dash.draw('histrows', (tb) => {
  const d = dash.data('squad_seasons');
  tb.replaceChildren();
  if (d.status === 'error') { const tr = NV.el('tr'); const td = NV.el('td', 'nv-l', "The squad history didn't load."); td.colSpan = 9; tr.append(td); tb.append(tr); return; }
  if (d.status !== 'ok') return;
  const f2 = d3.format('.2f'), dash_ = (v) => (v === null || v === undefined ? '—' : v);
  histRows().forEach((r) => {
    const tr = NV.link(NV.el('tr', /Left/.test(r.status) ? 'is-past' : null), 'player', NV.slug(r.player), `${r.player}, player page`);
    tr.setAttribute('data-key', [r.season, r.player].map(encodeURIComponent).join(','));
    [[r.player, 'nv-l'], [dash_(r.position), 'nv-l'], [r.status, 'nv-l'], [dash_(r.apps)], [dash_(r.goals)], [dash_(r.assists)], [r.avg_rating === null ? '—' : f2(r.avg_rating)], [r.minutes === null ? '—' : d3.format(',')(r.minutes)], [r.source || '—', 'nv-l']]
      .forEach(([v, c]) => tr.append(NV.el('td', c || null, v)));
    tb.append(tr);
  });
});
dash.draw('registerrows', (tb) => {
  const d = dash.data('player_register');
  tb.replaceChildren();
  if (d.status === 'error') { const tr = NV.el('tr'); const td = NV.el('td', 'nv-l', "The player list didn't load."); td.colSpan = 11; tr.append(td); tb.append(tr); return; }
  if (d.status !== 'ok') return;
  const dash_ = (v) => (v === null || v === undefined ? '—' : v);
  d.data.forEach((r) => {
    const tr = NV.link(NV.el('tr', r.status === 'Left' ? 'is-past' : null), 'player', NV.slug(r.player), `${r.player}, player page`);
    tr.setAttribute('data-key', encodeURIComponent(r.player));
    [[r.player, 'nv-l'], [dash_(r.position), 'nv-l'], [r.status, 'nv-l'], [r.first_season === r.last_season ? r.first_season : `${r.first_season} – ${r.last_season}`, 'nv-l'], [r.seasons], [r.joined, 'nv-l'], [dash_(r.left), 'nv-l'], [dash_(r.apps)], [dash_(r.goals)], [dash_(r.assists)], [r.stat_seasons]]
      .forEach(([v, c]) => tr.append(NV.el('td', c || null, v)));
    tb.append(tr);
  });
});
})();
