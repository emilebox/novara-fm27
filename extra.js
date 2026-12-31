(() => {
// ---------- Plugin data (schema 2): form, underlying numbers, fitness, contracts, fixtures, club, scouting ----------
(() => {
  const n = (x) => (x === null || x === '' || x === undefined ? null : Number(x));
  const latestBy = (rows, key) => { const top = rows.reduce((m, r) => (String(r[key] || '') > m ? String(r[key]) : m), ''); return rows.filter((r) => String(r[key] || '') === top); };
  const latestSeason = (rows) => { const top = rows.reduce((m, r) => (String(r.season || '') > m ? String(r.season) : m), ''); return rows.filter((r) => String(r.season || '') === top); };
  const r1 = (x) => (x === null || !Number.isFinite(x) ? null : Math.round(x * 10) / 10);
  const r2 = (x) => (x === null || !Number.isFinite(x) ? null : Math.round(x * 100) / 100);
  const per90 = (v, mins) => (v === null || !mins ? null : r2((v / mins) * 90));
  const GROUPS = {
    technical: ['Corners','Crossing','Dribbling','Finishing','First Touch','Free Kick Taking','Heading','Long Shots','Long Throws','Marking','Passing','Penalty Taking','Tackling','Technique'],
    mental: ['Aggression','Anticipation','Bravery','Composure','Concentration','Decisions','Determination','Flair','Leadership','Off The Ball','Positioning','Team Work','Vision','Work Rate'],
    physical: ['Acceleration','Agility','Balance','Jumping Reach','Natural Fitness','Pace','Stamina','Strength'],
    goalkeeping: ['Aerial Reach','Command Of Area','Communication','Eccentricity','Handling','Kicking','One On Ones','Punching','Reflexes','Rushing Out (Tendency)','Throwing']
  };

  dash.calc('form_now', {
    title: 'Player form this season, match by match',
    description: 'Each player\'s line-up entries in the latest season: games, average match rating, the last eight ratings, goals, assists, expected goals and assists, and key passes per 90 minutes.',
    inputs: ['player_match_ratings'],
    fn: (rows) => {
      const season = latestSeason(rows);
      const by = new Map();
      season.slice().sort((a, b) => String(a.date).localeCompare(String(b.date))).forEach((r) => {
        if (!by.has(r.player)) by.set(r.player, []);
        by.get(r.player).push(r);
      });
      return [...by.entries()].map(([player, list]) => {
        const rated = list.filter((r) => n(r.rating) !== null);
        const sum = (k) => list.reduce((s, r) => s + (n(r[k]) || 0), 0);
        const mins = sum('minutes');
        return {
          player, season: list[0].season, apps: list.length, starts: list.filter((r) => String(r.started).toLowerCase() === 'true').length,
          minutes: mins, avg_rating: rated.length ? r2(rated.reduce((s, r) => s + n(r.rating), 0) / rated.length) : null,
          last8: rated.slice(-8).map((r) => `${r.date}|${r.opponent}|${r.result}|${n(r.rating)}`).join(';'),
          goals: sum('goals'), assists: sum('assists'), xg: r2(sum('xg')), xa: r2(sum('xa')),
          key_passes_p90: per90(sum('key_passes'), mins), position: (list[list.length - 1].position_played || '')
        };
      }).sort((a, b) => b.minutes - a.minutes);
    }
  });

  dash.calc('adv_now', {
    title: 'Underlying numbers from the latest snapshot',
    description: 'The advanced season stats from the newest plugin snapshot, with shots, key passes, chances created, tackles and interceptions also shown per 90 minutes.',
    inputs: ['player_advanced_stats'],
    fn: (rows) => latestBy(rows, 'snapshot_date').filter((r) => n(r.minutes) > 0).map((r) => {
      const m = n(r.minutes);
      return {
        player: r.player, position: r.position, snapshot_date: r.snapshot_date, minutes: m,
        xg: n(r.xg), xa: n(r.xa), shots_p90: per90(n(r.shots), m), key_passes_p90: per90(n(r.key_passes), m), chances_created_p90: per90(n(r.chances_created), m),
        pass_completion_pct: n(r.pass_completion_pct), progressive_passes_p90: per90(n(r.progressive_passes), m), dribbles_p90: per90(n(r.dribbles_completed), m),
        tackles_p90: per90(n(r.tackles_won), m), tackle_success_pct: n(r.tackle_success_pct), interceptions_p90: per90(n(r.interceptions), m),
        headers_won_pct: n(r.headers_won_pct), distance_per_90_km: n(r.distance_per_90_km), mistakes: n(r.mistakes_leading_to_goal),
        clean_sheets: n(r.clean_sheets), saves_pct: n(r.saves_pct)
      };
    }).sort((a, b) => b.minutes - a.minutes)
  });

  dash.calc('fitness_now', {
    title: 'Fitness and availability',
    description: 'First-team players from the newest snapshot with their condition, match sharpness, morale, and any injury or suspension. Unavailable players are listed first.',
    inputs: ['squad_status'],
    fn: (rows) => latestBy(rows, 'as_of').filter((r) => r.status !== 'loaned_out').map((r) => ({
      player: r.player, position: r.position, as_of: r.as_of, condition_pct: n(r.condition_pct), match_sharpness_pct: n(r.match_sharpness_pct), morale: r.morale || null,
      injury: r.injury_type || null, injury_return: r.injury_return || null, suspension: n(r.suspension_matches) ? `${n(r.suspension_matches)} match${n(r.suspension_matches) > 1 ? 'es' : ''}` : null,
      unavailable: !!(r.injury_type || n(r.suspension_matches))
    })).sort((a, b) => (b.unavailable - a.unavailable) || ((a.condition_pct ?? 101) - (b.condition_pct ?? 101)))
  });

  dash.calc('contracts_now', {
    title: 'Contracts and value',
    description: 'Contract details from the newest snapshot, soonest expiry first, with months left counted from the snapshot date.',
    inputs: ['squad_status'],
    fn: (rows) => latestBy(rows, 'as_of').map((r) => {
      const asOf = r.as_of ? new Date(r.as_of + 'T00:00:00Z') : null, exp = r.contract_expires ? new Date(r.contract_expires + 'T00:00:00Z') : null;
      const months = asOf && exp ? Math.round(((exp - asOf) / 86400000) / 30.44) : null;
      return {
        player: r.player, position: r.position, age: n(r.age), squad_status: r.squad_status || null, on_loan: r.loan_direction ? `${r.loan_direction === 'in' ? 'In from' : 'Out to'} ${r.loan_club}` : null,
        wage_weekly_gbp: n(r.wage_weekly_gbp), contract_expires: r.contract_expires || null, months_left: months, release_clause_gbp: n(r.release_clause_gbp),
        value_gbp: n(r.value_gbp), personality: r.personality || null, preferred_foot: r.preferred_foot || null, height_cm: n(r.height_cm), nationality: r.nationality || null,
        caps: n(r.intl_caps), intl_country: r.intl_country || null
      };
    }).sort((a, b) => ((a.months_left ?? 999) - (b.months_left ?? 999)) || ((b.wage_weekly_gbp || 0) - (a.wage_weekly_gbp || 0)))
  });

  dash.calc('fixtures_now', {
    title: 'Fixtures this season',
    description: 'Every Novara fixture from the newest snapshot, with friendlies left out. Played games without a match file are flagged.',
    inputs: ['fixtures'],
    fn: (rows) => latestBy(rows, 'as_of').filter((r) => r.competition_type !== 'friendly').map((r) => {
      const played = n(r.goals_for) !== null;
      const gf = n(r.goals_for), ga = n(r.goals_against);
      return {
        date: r.date, competition: r.competition, stage: r.stage || null, opponent: r.opponent, venue: r.venue, played,
        result: played ? (gf > ga ? 'W' : gf === ga ? 'D' : 'L') : null, score: played ? `${gf}-${ga}` : null,
        missing_file: played && String(r.match_file).toLowerCase() === 'false'
      };
    }).sort((a, b) => String(a.date).localeCompare(String(b.date)))
  });

  dash.calc('club_now', {
    title: 'Board and finances, latest',
    description: 'The newest club status row: board confidence and expectations, balance, wages against the wage budget, transfer budget and attendance.',
    inputs: ['club_status'],
    fn: (rows) => {
      const s = rows.slice().sort((a, b) => String(a.as_of).localeCompare(String(b.as_of)));
      const r = s[s.length - 1];
      if (!r) return [];
      return [{
        as_of: r.as_of, board_confidence: r.board_confidence || null, league_expectation: r.league_expectation || null, cup_expectation: r.cup_expectation || null,
        reputation: r.reputation || null, balance_gbp: n(r.balance_gbp), wage_bill_weekly_gbp: n(r.wage_bill_weekly_gbp), wage_budget_weekly_gbp: n(r.wage_budget_weekly_gbp),
        transfer_budget_gbp: n(r.transfer_budget_gbp), average_attendance: n(r.average_attendance), capacity: n(r.capacity),
        season_income_gbp: n(r.season_income_gbp), season_expenditure_gbp: n(r.season_expenditure_gbp)
      }];
    }
  });

  dash.calc('shortlist_now', {
    title: 'Scouting shortlists',
    description: 'Players on the newest exported shortlists, with the lists each is on (separated by commas), with averages of the attributes FM shows (a range counts as its middle) and how many of the 47 attributes are known.',
    inputs: ['shortlist'],
    fn: (rows) => latestBy(rows, 'as_of').map((r) => {
      const val = (a) => { const v = String(r[a] ?? '').trim(); if (!v) return null; const m = v.match(/^(\d+)\s*-\s*(\d+)$/); return m ? (Number(m[1]) + Number(m[2])) / 2 : (Number.isFinite(Number(v)) ? Number(v) : null); };
      const avg = (cols) => { const v = cols.map(val).filter((x) => x !== null); return v.length ? r1(v.reduce((s, x) => s + x, 0) / v.length) : null; };
      const isGK = /^GK/.test(r.position || '');
      const all = [...GROUPS.technical, ...GROUPS.mental, ...GROUPS.physical, ...GROUPS.goalkeeping];
      return {
        player: r.player, club: r.club || 'Free agent', age: n(r.age), position: r.position, nationality: r.nationality, as_of: r.as_of, shortlists: String(r.shortlists || r.shortlist_name || '').split('|').map((s) => s.trim()).filter(Boolean).join(', '), read_on: r.read_on || r.as_of,
        value_gbp: n(r.value_gbp), asking_price_gbp: n(r.asking_price_gbp), wage_weekly_gbp: n(r.wage_weekly_gbp), contract_expires: r.contract_expires || null,
        apps: n(r.apps), goals: n(r.goals), assists: n(r.assists), avg_rating: n(r.avg_rating),
        tech_or_gk: avg(isGK ? GROUPS.goalkeeping : GROUPS.technical), mental: avg(GROUPS.mental), physical: avg(GROUPS.physical),
        known: all.filter((a) => val(a) !== null).length
      };
    }).sort((a, b) => (b.avg_rating ?? 0) - (a.avg_rating ?? 0))
  });

  dash.calc('loans_now', {
    title: 'Players out on loan',
    description: 'Loaned-out players from the newest snapshot, with their stats at the loan club this season.',
    inputs: ['loaned_out'],
    fn: (rows) => latestBy(rows, 'as_of').map((r) => ({ player: r.player, club: r.club, club_division: r.club_division, loan_ends: r.loan_ends || null, apps: n(r.apps), goals: n(r.goals), assists: n(r.assists), avg_rating: n(r.avg_rating), minutes: n(r.minutes) }))
      .sort((a, b) => (b.apps ?? 0) - (a.apps ?? 0))
  });

  // ---------- drawing helpers ----------
  const f1 = d3.format('.1f'), f2 = d3.format('.2f'), fc = d3.format(',');
  const dash_ = (v, f) => (v === null || v === undefined || v === '' ? '—' : (f ? f(v) : String(v)));
  const empty = (el, msg) => el.append(NV.el('p', 'nv-empty', msg || 'This fills in after the next nightly update from the plugin.'));
  const OPENS = { match_team_stats: (r) => ['match', r.date, `${r.opponent}, full match`], fixtures_now: (r) => (r.played ? ['match', r.date, `${r.opponent}, full match`] : ['opponent', NV.slug(r.opponent.replace(/^Hellas /, '')), r.opponent]) };
  const rowsTo = (tb, src, rows, cells, key, cls) => {
    tb.replaceChildren();
    rows.forEach((r) => {
      const tr = NV.el('tr', cls ? cls(r) : null);
      tr.setAttribute('data-key', [].concat(key(r)).map((k) => encodeURIComponent(String(k))).join(','));
      cells(r).forEach(([v, c]) => { const td = NV.el('td', c || null); if (v instanceof Node) td.append(v); else td.textContent = v; tr.append(td); });
      NV.link(tr, ...(OPENS[src] ? OPENS[src](r) : ['player', NV.slug(r.player), r.player]));
      tb.append(tr);
    });
  };
  const emptyRow = (tb, cols, msg) => { tb.replaceChildren(); const tr = NV.el('tr'); const td = NV.el('td', 'nv-l', msg || 'Fills in after the next nightly update from the plugin.'); td.colSpan = cols; td.style.color = 'var(--muted)'; tr.append(td); tb.append(tr); };
  const band = (x) => (x === null ? '' : x >= 7.5 ? 'is-hi' : x >= 7 ? 'is-good' : x >= 6.5 ? 'is-ok' : 'is-low');
  const ratingChip = (x, title) => { const s = NV.el('span', `nv-rt ${band(x)}`, x === null ? '—' : f1(x)); if (title) s.title = title; return s; };
  const ready = (d, el) => { if (d.status === 'loading') return false; if (d.status !== 'ok') { NV.failed(el, d, 'This section'); return false; } return true; };

  // ---------- Overview panels ----------
  dash.draw('ov_next', (ul) => {
    const d = dash.data('fixtures_now');
    ul.replaceChildren();
    if (!ready(d, ul)) return;
    const next = d.data.filter((r) => !r.played).slice(0, 5);
    if (!next.length) { const li = NV.el('li'); li.append(NV.el('span', 'nv-li-ico', '·'), NV.el('small', null, d.data.length ? 'No fixtures left this season.' : 'Fixtures fill in after the next nightly update.'), NV.el('span')); ul.append(li); return; }
    next.forEach((r) => {
      const li = NV.el('li'); const mid = NV.el('div');
      mid.append(NV.el('b', null, `${r.opponent} (${r.venue === 'Home' ? 'h' : r.venue === 'Away' ? 'a' : 'n'})`), NV.el('small', null, [r.competition, r.stage].filter(Boolean).join(' · ')));
      NV.link(li, 'opponent', NV.slug(r.opponent.replace(/^Hellas /, '')), r.opponent);
      li.append(NV.el('span', 'nv-li-ico', r.venue === 'Home' ? 'H' : 'A'), mid, NV.el('span', 'nv-li-r', NV.date(r.date, '%-d %b')));
      ul.append(li);
    });
  });
  dash.draw('ov_avail', (ul) => {
    const d = dash.data('fitness_now');
    ul.replaceChildren();
    if (!ready(d, ul)) return;
    const out = d.data.filter((r) => r.unavailable);
    if (!d.data.length) { const li = NV.el('li'); li.append(NV.el('span', 'nv-li-ico', '·'), NV.el('small', null, 'Fills in after the next nightly update.'), NV.el('span')); ul.append(li); return; }
    if (!out.length) { const li = NV.el('li'); li.append(NV.el('span', 'nv-li-ico', '✓'), NV.el('div', null, 'Everyone available'), NV.el('span')); ul.append(li); return; }
    out.slice(0, 6).forEach((r) => {
      const li = NV.el('li'); const mid = NV.el('div');
      mid.append(NV.el('b', null, r.player), NV.el('small', null, r.injury ? `${r.injury} · ${r.injury_return || 'return unknown'}` : `Suspended, ${r.suspension}`));
      NV.link(li, 'player', NV.slug(r.player), r.player);
      li.append(NV.el('span', 'nv-li-ico is-out', r.injury ? '✚' : '■'), mid, NV.el('span', 'nv-li-r', r.position || ''));
      ul.append(li);
    });
  });
  const clubText = (fn) => (el) => {
    const d = dash.data('club_now');
    if (d.status === 'loading') { el.classList.add('dash-skeleton'); return; }
    el.classList.remove('dash-skeleton');
    const k = d.status === 'ok' && d.data[0];
    el.textContent = k ? (fn(k) ?? '—') : '—';
  };
  dash.draw('cl_board', clubText((k) => k.board_confidence ? k.board_confidence.replace(/^To summarise, /i, '').replace(/^\w/, (c) => c.toUpperCase()) : null));
  dash.draw('cl_expect', clubText((k) => [k.league_expectation, k.cup_expectation].filter(Boolean).join(' · ') || null));
  dash.draw('cl_balance', clubText((k) => (k.balance_gbp === null ? null : (k.balance_gbp < 0 ? '−' : '') + NV.gbp(Math.abs(k.balance_gbp)))));
  dash.draw('cl_wages', clubText((k) => (k.wage_bill_weekly_gbp === null ? null : `${NV.gbp(k.wage_bill_weekly_gbp)} a week of ${k.wage_budget_weekly_gbp === null ? '—' : NV.gbp(k.wage_budget_weekly_gbp)} budget`)));
  dash.draw('cl_transfer', clubText((k) => (k.transfer_budget_gbp === null ? null : NV.gbp(k.transfer_budget_gbp))));
  dash.draw('cl_att', clubText((k) => (k.average_attendance === null ? null : `${fc(k.average_attendance)}${k.capacity ? ` of ${fc(k.capacity)}` : ''}`)));
  dash.draw('cl_asof', clubText((k) => NV.date(k.as_of)));
  dash.draw('cl_season_money', clubText((k) => (k.season_income_gbp === null ? null : `${NV.gbp(k.season_income_gbp)} in, ${k.season_expenditure_gbp === null ? '—' : NV.gbp(k.season_expenditure_gbp)} out`)));

  // ---------- Squad tab ----------
  dash.draw('formrows', (tb) => {
    const d = dash.data('form_now');
    if (d.status === 'loading') return;
    if (d.status !== 'ok' || !d.data.length) { emptyRow(tb, 11); return; }
    rowsTo(tb, 'form_now', d.data, (r) => {
      const strip = NV.el('span', 'nv-rts');
      String(r.last8 || '').split(';').filter(Boolean).forEach((s) => { const [date, opp, res, rt] = s.split('|'); const c = ratingChip(rt === 'null' ? null : Number(rt), `${NV.date(date, '%-d %b')} · ${opp} · ${res}`); c.setAttribute('data-open', `match:${date}`); strip.append(c); });
      return [[r.player, 'nv-l'], [r.position || '—', 'nv-l'], [r.apps], [fc(r.minutes)], [ratingChip(r.avg_rating)], [strip, 'nv-l'], [r.goals], [r.assists], [dash_(r.xg, f2)], [dash_(r.xa, f2)], [dash_(r.key_passes_p90, f2)]];
    }, (r) => r.player);
  });
  dash.draw('advrows', (tb) => {
    const d = dash.data('adv_now');
    if (d.status === 'loading') return;
    if (d.status !== 'ok' || !d.data.length) { emptyRow(tb, 17); return; }
    rowsTo(tb, 'adv_now', d.data, (r) => [[r.player, 'nv-l'], [r.position || '—', 'nv-l'], [fc(r.minutes)], [dash_(r.xg, f2)], [dash_(r.xa, f2)], [dash_(r.shots_p90, f2)], [dash_(r.key_passes_p90, f2)], [dash_(r.chances_created_p90, f2)],
      [dash_(r.pass_completion_pct)], [dash_(r.progressive_passes_p90, f2)], [dash_(r.dribbles_p90, f2)], [dash_(r.tackles_p90, f2)], [dash_(r.tackle_success_pct)], [dash_(r.interceptions_p90, f2)], [dash_(r.headers_won_pct)], [dash_(r.distance_per_90_km, f1)],
      [r.clean_sheets !== null || r.saves_pct !== null ? `${dash_(r.clean_sheets)} / ${dash_(r.saves_pct)}%` : (r.mistakes ? `${r.mistakes} err` : '—')]], (r) => r.player);
  });
  dash.draw('adv_asof', (el) => { const d = dash.data('adv_now'); el.textContent = d.status === 'ok' && d.data[0] ? NV.date(d.data[0].snapshot_date) : '—'; });
  dash.draw('fitrows', (tb) => {
    const d = dash.data('fitness_now');
    if (d.status === 'loading') return;
    if (d.status !== 'ok' || !d.data.length) { emptyRow(tb, 7); return; }
    const pct = (v, warn) => { const s = NV.el('span', v !== null && v < warn ? 'nv-warn' : null, v === null ? '—' : `${v}%`); return s; };
    rowsTo(tb, 'fitness_now', d.data, (r) => [[r.player, 'nv-l'], [r.position || '—', 'nv-l'], [pct(r.condition_pct, 85)], [pct(r.match_sharpness_pct, 70)], [r.morale || '—', 'nv-l'],
      [r.injury ? NV.el('span', 'nv-warn', r.injury) : (r.suspension ? NV.el('span', 'nv-warn', `Suspended, ${r.suspension}`) : '—'), 'nv-l'], [r.injury_return || '—', 'nv-l']], (r) => r.player, (r) => (r.unavailable ? 'is-alert' : null));
  });
  dash.draw('fit_asof', (el) => { const d = dash.data('fitness_now'); el.textContent = d.status === 'ok' && d.data[0] ? NV.date(d.data[0].as_of) : '—'; });
  dash.draw('contractrows', (tb) => {
    const d = dash.data('contracts_now');
    if (d.status === 'loading') return;
    if (d.status !== 'ok' || !d.data.length) { emptyRow(tb, 11); return; }
    rowsTo(tb, 'contracts_now', d.data, (r) => [[r.player, 'nv-l'], [r.position || '—', 'nv-l'], [dash_(r.age)], [r.on_loan || r.squad_status || '—', 'nv-l'], [r.wage_weekly_gbp === null ? '—' : NV.gbp(r.wage_weekly_gbp)],
      [r.contract_expires ? NV.date(r.contract_expires, '%b %Y') : '—'], [r.months_left === null ? '—' : NV.el('span', r.months_left <= 12 ? 'nv-warn' : null, String(r.months_left))], [r.release_clause_gbp === null ? '—' : NV.gbp(r.release_clause_gbp)],
      [r.value_gbp === null ? '—' : NV.gbp(r.value_gbp)], [r.personality || '—', 'nv-l'], [[r.nationality, r.caps ? `${r.caps} caps` : null].filter(Boolean).join(' · ') || '—', 'nv-l']], (r) => r.player);
  });

  // ---------- Matches tab ----------
  dash.draw('teamstatrows', (tb) => {
    const d = dash.data('match_team_stats');
    if (d.status === 'loading') return;
    const rows = d.status === 'ok' ? latestSeason(d.data).slice().sort((a, b) => String(b.date).localeCompare(String(a.date))) : [];
    if (!rows.length) { emptyRow(tb, 10); return; }
    const pair = (a, b) => `${dash_(n(a))}–${dash_(n(b))}`;
    rowsTo(tb, 'match_team_stats', rows, (r) => [[NV.date(r.date, '%-d %b'), 'nv-l'], [`${r.opponent} (${r.venue === 'Home' ? 'h' : 'a'})`, 'nv-l'], [NV.el('span', `nv-pill is-${r.result}`, r.result || '?')],
      [`${r.formation_for || '?'} v ${r.formation_against || '?'}`, 'nv-l'], [n(r.possession_for) === null ? '—' : `${n(r.possession_for)}%`], [pair(r.shots_for, r.shots_against)], [pair(r.shots_on_target_for, r.shots_on_target_against)],
      [pair(r.clear_cut_chances_for, r.clear_cut_chances_against)], [pair(r.corners_for, r.corners_against)], [n(r.pass_completion_for) === null ? '—' : `${n(r.pass_completion_for)}%`]], (r) => [r.season, r.date]);
  });
  dash.draw('fixturerows', (tb) => {
    const d = dash.data('fixtures_now');
    if (d.status === 'loading') return;
    if (d.status !== 'ok' || !d.data.length) { emptyRow(tb, 6); return; }
    rowsTo(tb, 'fixtures_now', d.data, (r) => [[NV.date(r.date, '%a %-d %b'), 'nv-l'], [[r.competition, r.stage].filter(Boolean).join(' · '), 'nv-l'], [r.opponent, 'nv-l'], [r.venue, 'nv-l'],
      [r.played ? NV.el('span', `nv-pill is-${r.result}`, r.result) : '—'], [r.played ? (r.missing_file ? `${r.score} · no match file` : r.score) : 'To play']], (r) => r.date, (r) => (r.played ? 'is-past' : null));
  });

  // ---------- Transfers tab ----------
  dash.draw('loanrows', (tb) => {
    const d = dash.data('loans_now');
    if (d.status === 'loading') return;
    if (d.status !== 'ok' || !d.data.length) { emptyRow(tb, 8); return; }
    rowsTo(tb, 'loans_now', d.data, (r) => [[r.player, 'nv-l'], [r.club, 'nv-l'], [r.club_division || '—', 'nv-l'], [r.loan_ends ? NV.date(r.loan_ends, '%b %Y') : '—'], [dash_(r.apps)], [dash_(r.goals)], [dash_(r.assists)], [r.avg_rating === null ? '—' : ratingChip(r.avg_rating)]], (r) => r.player);
  });

  // ---------- Manager tab: finances over time ----------
  dash.draw('financechart', (el) => {
    const d = dash.data('club_status');
    el.replaceChildren();
    if (d.status === 'loading') return;
    const rows = d.status === 'ok' ? d.data.map((r) => ({ t: new Date(r.as_of + 'T00:00:00Z'), bal: n(r.balance_gbp), wb: n(r.wage_bill_weekly_gbp), wbud: n(r.wage_budget_weekly_gbp) })).filter((r) => r.bal !== null && !isNaN(r.t)).sort((a, b) => a.t - b.t) : [];
    if (rows.length < 2) { empty(el, 'The balance chart needs at least two snapshots; it fills in as the nightly update runs.'); return; }
    const W = el.clientWidth || 600, H = 240, m = { top: 14, right: 12, bottom: 26, left: 58 };
    const x = d3.scaleUtc().domain(d3.extent(rows, (r) => r.t)).range([m.left, W - m.right]);
    const y = d3.scaleLinear().domain(d3.extent([0, ...rows.map((r) => r.bal)])).nice().range([H - m.bottom, m.top]);
    const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('height', H).attr('role', 'img').attr('aria-label', 'Club bank balance at each snapshot');
    svg.append('g').attr('transform', `translate(${m.left},0)`).call(d3.axisLeft(y).ticks(4).tickFormat((v) => (v < 0 ? '−' : '') + NV.gbp(Math.abs(v))).tickSize(-(W - m.left - m.right)))
      .call((g) => g.select('.domain').remove()).call((g) => g.selectAll('line').style('stroke', NV.color.grid));
    svg.append('g').attr('transform', `translate(0,${H - m.bottom + 4})`).call(d3.axisBottom(x).ticks(Math.max(2, Math.floor(W / 110))).tickFormat(d3.utcFormat('%b %y')).tickSize(0)).call((g) => g.select('.domain').remove());
    svg.append('line').attr('x1', m.left).attr('x2', W - m.right).attr('y1', y(0)).attr('y2', y(0)).style('stroke', NV.color.muted).style('stroke-dasharray', '3 3');
    svg.append('path').datum(rows).attr('d', d3.line().x((r) => x(r.t)).y((r) => y(r.bal))).style('fill', 'none').style('stroke', NV.color.accent).style('stroke-width', 2.5);
    const last = rows[rows.length - 1];
    svg.append('circle').attr('cx', x(last.t)).attr('cy', y(last.bal)).attr('r', 4).style('fill', NV.color.accent);
  });

  // ---------- Scouting tab ----------
  dash.calc('shortlist_cover', {
    title: 'Shortlists and how complete they are',
    description: 'Each FM shortlist in the newest export: players in the file, players in FM, and how many are missing from the file.',
    inputs: ['shortlist_lists'],
    fn: (rows) => latestBy(rows, 'as_of').map((r) => { const a = n(r.players), b = n(r.players_in_fm); return { name: r.name, players: a, players_in_fm: b, missing: a !== null && b !== null ? Math.max(0, b - a) : null, complete: r.complete === null || r.complete === '' ? null : String(r.complete) === 'true', read_on: r.read_on || null }; })
  });
  const PAGE = 100;
  const S = { list: '', shown: PAGE };
  const val = (id) => { const e = document.getElementById(id); return e ? e.value : ''; };
  const onList = (r, l) => !l || r.shortlists.split(', ').includes(l);
  // "D/WB (R), M/AM (RLC)" → [{ roles: ['D','WB'], sides: 'R' }, …]
  const spots = (p) => String(p || '').split(',').map((s) => { const m = s.trim().match(/^([A-Z/]+)(?:\s*\(([RLC]+)\))?$/); return m ? { roles: m[1].split('/'), sides: m[2] || 'C' } : null; }).filter(Boolean);
  const plays = (roles, sides) => (p) => spots(p).some((s) => s.roles.some((r) => roles.includes(r)) && [...sides].some((c) => s.sides.includes(c)));
  const POS = { gk: plays(['GK'], 'C'), rb: plays(['D', 'WB'], 'R'), cb: plays(['D'], 'C'), lb: plays(['D', 'WB'], 'L'), dm: plays(['DM'], 'C'), cm: plays(['M'], 'C'), am: plays(['AM'], 'C'), rw: plays(['M', 'AM'], 'R'), lw: plays(['M', 'AM'], 'L'), st: plays(['ST'], 'C') };
  const SORT = { value: ['value_gbp', -1], wage: ['wage_weekly_gbp', 1], age: ['age', 1], rating: ['avg_rating', -1], tech: ['tech_or_gk', -1], mental: ['mental', -1], physical: ['physical', -1] };
  const scouted = () => {
    const d = dash.data('shortlist_now'); if (d.status !== 'ok') return [];
    const pos = POS[val('sl-pos')], age = val('sl-age').split('-').map(Number), [k, dir] = SORT[val('sl-sort')] || SORT.rating;
    return d.data.filter((r) => onList(r, S.list) && (!pos || pos(r.position)) && (age.length < 2 || (r.age !== null && r.age >= age[0] && r.age <= age[1])))
      .sort((a, b) => (a[k] === null) - (b[k] === null) || dir * (a[k] - b[k]) || a.player.localeCompare(b.player));
  };
  const redraw = () => { S.shown = PAGE; ['scout_cover', 'scout_count', 'shortrows'].forEach((x) => dash.draw(x)); };
  dash.draw('scout_name', (el) => { const d = dash.data('shortlist_now'); el.textContent = d.status === 'ok' && d.data[0] ? NV.date(d.data[0].as_of) : '—'; });
  dash.draw('scout_lists', (sel) => {
    const d = dash.data('shortlist_now'), c = dash.data('shortlist_cover');
    if (d.status !== 'ok') { sel.replaceChildren(); return; }
    const names = Array.from(new Set([...(c.status === 'ok' ? c.data.map((r) => r.name) : []), ...d.data.flatMap((r) => r.shortlists.split(', '))])).filter(Boolean);
    sel.replaceChildren(new Option(`All shortlists (${d.data.length})`, ''), ...names.map((x) => new Option(`${x} (${d.data.filter((r) => onList(r, x)).length})`, x)));
    if (!names.includes(S.list)) S.list = '';
    sel.value = S.list;
    sel.onchange = () => { S.list = sel.value; redraw(); };
  });
  dash.draw('scout_cover', (el) => {
    const c = dash.data('shortlist_cover');
    if (c.status !== 'ok') { el.textContent = ''; return; }
    const why = 'Usually a filter on that list in FM is hiding them, so clear it and open the list again. Players who are now at Novara are also left out.';
    const never = (r) => r.players === null, short = (r) => r.missing > 0 || r.complete === false;
    if (S.list) {
      const r = c.data.find((q) => q.name === S.list);
      el.textContent = !r ? '' : never(r) ? 'This list has never been opened in FM since the plugin was updated, so its players are not here yet. Open it once in FM.' : short(r) ? `Incomplete: ${r.players} of ${r.players_in_fm ?? 'an unknown number of'} players. ${why}` : `Complete: all ${r.players} players, read ${NV.date(r.read_on)}.`;
    } else {
      const bad = c.data.filter((r) => never(r) || short(r));
      el.textContent = bad.length ? `Incomplete lists: ${bad.map((r) => (never(r) ? `${r.name} (never opened)` : `${r.name} (${r.players} of ${r.players_in_fm ?? '?'})`)).join(', ')}. ${why}` : 'Every shortlist is complete.';
    }
  });
  dash.draw('scout_count', (el) => { const l = scouted(); el.textContent = !l.length ? 'No players match' : l.length > S.shown ? `Showing the first ${S.shown} of ${fc(l.length)} players` : `${fc(l.length)} player${l.length === 1 ? '' : 's'}`; document.querySelectorAll('#sl-more').forEach((b) => { const h = l.length <= S.shown; if (b.hidden !== h) b.hidden = h; }); });
  dash.draw('shortrows', (tb) => {
    const d = dash.data('shortlist_now');
    if (d.status === 'loading') return;
    if (d.status !== 'ok' || !d.data.length) { emptyRow(tb, 16, 'Your shortlists fill in after the next nightly update from the plugin.'); return; }
    const l = scouted();
    if (!l.length) { emptyRow(tb, 16, 'No player on this shortlist matches those filters.'); return; }
    rowsTo(tb, 'shortlist_now', l.slice(0, S.shown), (r) => [[r.player, 'nv-l'], [r.position || '—', 'nv-l'], [dash_(r.age)], [r.club, 'nv-l'], [r.value_gbp === null ? '—' : NV.gbp(r.value_gbp)], [r.wage_weekly_gbp === null ? '—' : `${NV.gbp(r.wage_weekly_gbp)}/wk`], [r.contract_expires ? NV.date(r.contract_expires, '%b %Y') : '—'], [dash_(r.apps)], [dash_(r.goals)], [dash_(r.assists)], [r.avg_rating === null ? '—' : ratingChip(r.avg_rating)],
      [dash_(r.tech_or_gk, f1)], [dash_(r.mental, f1)], [dash_(r.physical, f1)], [`${r.known}/47`], [r.shortlists || '—', 'nv-l']], (r) => r.player);
  });
  ['sl-pos', 'sl-age', 'sl-sort'].forEach((id) => document.querySelectorAll('#' + id).forEach((e) => { e.onchange = redraw; }));
  document.querySelectorAll('#sl-more').forEach((b) => { b.onclick = () => { S.shown += PAGE; dash.draw('scout_count'); dash.draw('shortrows'); }; });
})();
})();
