/* ===== PROTOTYPE: Timeline view. Throwaway code, added to a copy of the template by prototype/timeline/make.mjs. =====
   Round 3: Harvey picked H, the logbook beside one moment, and asked for its left side as the 21st.dev stepper with
   groups that open in place. ?groups=week groups by week, the default groups by phase. ?meetings=off shows a project
   with no meeting notes. B and D, the parents of H, stay in the switcher. L is H with the plain list it had before.
   L, G, E, F and C are out of the switcher but still open with ?variant=.
   Reads M.timeline (phases, events, weeks, end) plus what the map already holds: people's work trails, history, features. */
(function timelinePrototype() {
  const TLD = M.timeline; if (!TLD) return;
  ICON.clock = '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>';
  ICON.flag = '<path d="M5 21V4M5 4h12l-2 4 2 4H5"/>';
  ICON.code = '<path d="M8 7l-5 5 5 5M16 7l5 5-5 5"/>';
  ICON.pin = '<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="9"/>';
  NAV['Timeline'] = ['timeline', 'clock', 'Timeline'];
  VIEWS.splice(1, 0, ['timeline', 'Timeline', 'clock']);
  const pg = app.querySelector('.page'), sec = document.createElement('section');
  sec.innerHTML = '<h2>Timeline</h2><div id="tl"></div>';
  pg.insertBefore(sec, pg.querySelector('footer'));
  const host = sec.querySelector('#tl');

  const KEYS = ['H', 'B', 'D'], OLD = ['L', 'G', 'E', 'F', 'C'];
  const NAMES = { H: 'Stepper beside one moment', B: 'Logbook', D: 'One moment at a time', L: 'H with the plain list', G: 'A logbook you step through',
    E: 'Calendar over logbook', F: 'Calendar, list, stage', C: 'Lanes on a calendar' };
  const qs = new URLSearchParams(location.search), qv = (qs.get('variant') || 'H').toUpperCase();
  const S = { groupBy: qs.get('groups') === 'week' ? 'week' : 'phase', open: [], auto: true, v: KEYS.concat(OLD).includes(qv) ? qv : 'H', meet: qs.get('meetings') !== 'off', mo: null, filter: 'all', reveal: false, fresh: true };
  const T = iso => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
  const short = iso => day(iso).replace(/ \d{4}$/, '');
  const days = (a, b) => Math.round((T(b) - T(a)) / 864e5);
  const monday = iso => { const d = new Date(T(iso)); d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7); return d.toISOString().slice(0, 10); };
  const NOWD = M.updated;
  const KIND = { meeting: ['users', 'Meeting'], code: ['code', 'Week of code'], milestone: ['flag', 'Milestone'], forecast: ['clock', 'Expected'], now: ['pin', 'Now'], finish: ['flag', 'Finish'] };
  let X;

  /* one list of moments, oldest first: meetings and milestones from the map's timeline, one weekly summary of the code
     per week from the work trails, then now, what is expected, and the finish */
  function model() {
    const byWeek = {}, said = Object.fromEntries((TLD.weeks || []).map(w => [w.week, w]));
    PEOPLE.forEach(p => (p.trail || []).forEach(t => {
      const k = monday(t.date), e = byWeek[k] || (byWeek[k] = { week: k, date: t.date, kind: 'code', who: [], bits: [], features: [] });
      if (t.date > e.date) e.date = t.date;
      e.who.push(p.name); e.bits.push(...String(t.summary || '').split(/;\s*/).filter(Boolean)); e.features.push(...(t.features || []));
    }));
    const code = Object.values(byWeek).filter(e => e.bits.length).map(e => ({ ...e, who: [...new Set(e.who)], features: [...new Set(e.features)],
      title: said[e.week] ? said[e.week].title : e.bits[0].replace(/\.$/, '') + (e.bits.length > 1 ? `, and ${e.bits.length - 1} more` : ''), note: said[e.week] ? said[e.week].summary : '' }));
    const given = (TLD.events || []).filter(e => S.meet || (e.kind !== 'meeting' && e.src !== 'meeting'));
    const rank = { milestone: 0, meeting: 1, code: 2, forecast: 3 };
    const ev = given.concat(code).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : rank[a.kind] - rank[b.kind]);
    const past = ev.filter(e => e.kind !== 'forecast' && e.date <= NOWD), future = ev.filter(e => e.kind === 'forecast' || e.date > NOWD);
    const end = TLD.end || {}, endDate = end.date && end.date > NOWD ? end.date : NOWD;
    const now = { kind: 'now', date: NOWD, title: 'Now' }, fin = { kind: 'finish', date: endDate, title: 'Finish', basis: end.basis };
    const mo = [...past, now, ...future, fin];
    const phases = ((S.meet ? TLD.phases : TLD.codePhases) || TLD.phases || []).map(p => ({ ...p }));
    const start = [phases[0] && phases[0].from, mo[0].date].filter(Boolean).sort()[0];
    if (phases[0]) phases[0].from = start;
    phases.forEach((p, i) => { p.to = phases[i + 1] ? phases[i + 1].from : endDate; p.state = p.to <= NOWD ? 'past' : p.from <= NOWD ? 'now' : 'future'; });
    const phaseOf = d => { let k = 0; phases.forEach((p, i) => { if (p.from <= d) k = i; }); return k; };
    mo.forEach((m, i) => { m.i = i; m.ph = m.kind === 'finish' ? phases.length - 1 : phaseOf(m.date); });
    const span = Math.max(1, T(endDate) - T(start));
    return { mo, phases, start, end: endDate, endInfo: end, nowI: mo.indexOf(now), nowPh: phaseOf(NOWD), x: d => +((T(d) - T(start)) / span * 100).toFixed(2) };
  }

  /* small pieces every variant uses */
  const avs = e => (e.who || []).length ? `<span class="ini tl-who" title="${esc(e.who.join(', '))}">${e.who.slice(0, 4).map(n => `<i class="av">${esc(init(n))}</i>`).join('')}</span>` : '';
  const guess = e => (e.kind === 'forecast' || e.kind === 'finish') ? '<span class="badge tl-guess">Assumption</span>' : '';
  const lines = list => `<ul class="tl-agreed">${list.map(a => `<li>${esc(a)}</li>`).join('')}</ul>`;
  const tip = e => esc(short(e.date) + ' · ' + e.title);
  const count = e => (e.agreed || []).length ? `<span class="tl-n">${e.agreed.length} agreed</span>` : '';
  function feats(e) {
    const fs = (e.features || []).map(k => BY[k]).filter(Boolean);
    return fs.length ? `<ul class="feat tl-feat">${fs.slice(0, 6).map(f => `<li>${sqI(f)}<span>${esc(f.title)}</span></li>`).join('')}${fs.length > 6 ? `<li><span class="nx">and ${fs.length - 6} more</span></li>` : ''}</ul>` : '';
  }
  function nowBody() {
    const doing = F.filter(f => f.status === 'progress'), left = F.filter(f => si(f) < 3);
    return `${M.headline ? `<p class="tl-lead">${esc(M.headline)}</p>` : ''}
      ${doing.length ? `<p class="where">Being built</p><ul class="feat tl-feat">${doing.map(f => `<li>${sqI(f)}<span>${esc(f.title)}</span>${f.work && f.work.who ? `<span class="nx">${esc(f.work.who)}</span>` : ''}</li>`).join('')}</ul>` : ''}
      <p class="where">${left.length} of ${F.length} features still to reach testing${blocked.length ? ` · ${blocked.length} blocked` : ''}</p>`;
  }
  function body(e) {
    if (e.kind === 'now') return nowBody();
    if (e.kind === 'finish') return `<p>${esc(e.basis || '')}</p>${X.endInfo.target && S.meet ? `<p class="where">Asked for by ${day(X.endInfo.target.date)} · ${esc(X.endInfo.target.source || '')}</p>` : ''}`;
    const week = e.kind === 'meeting' ? X.mo.find(m => m.kind === 'code' && m.week === monday(e.date)) : null;
    return `${(e.agreed || []).length ? `<p class="where">Agreed</p>${lines(e.agreed)}` : ''}${e.note ? `<p>${esc(e.note)}</p>` : ''}${e.basis ? `<p>${esc(e.basis)}</p>` : ''}
      ${feats(e)}${week ? `<p class="where">In the code that week</p>${lines([week.title])}` : ''}${e.source ? `<p class="where">${esc(e.source)}</p>` : ''}`;
  }
  /* the stage and its buttons: one moment, large. D is built on it, and F borrows it. */
  function stage(e) {
    const ph = X.phases[e.ph];
    return `<div class="tld-stage k-${e.kind}"><p class="eyebrow">${e.i + 1} of ${X.mo.length}${ph ? ' · ' + esc(ph.title) : ''}</p>
      <div class="tld-kind">${ic(KIND[e.kind][0])}<span>${KIND[e.kind][1]} · ${day(e.date)}</span>${guess(e)}${avs(e)}</div>
      <h3 class="tld-title">${esc(e.kind === 'now' ? 'Where the project stands' : e.title)}</h3><div class="tl-body">${body(e)}</div></div>`;
  }
  const nav = () => `<button class="btn ghost" type="button" data-step="-1"${S.mo > 0 ? '' : ' disabled'}>Earlier</button><button class="btn ghost" type="button" data-mo="${X.nowI}">Now</button><button class="btn" type="button" data-step="1"${S.mo < X.mo.length - 1 ? '' : ' disabled'}>Later</button>`;
  /* the calendar: true distances in time, a line at now, the future hatched. C shows it with named lanes.
     E and F show it tight: meetings on top, weeks of code, milestones and what is expected underneath. */
  function calendar(full) {
    const x = X.x, ticks = []; let y = +X.start.slice(0, 4), m = +X.start.slice(5, 7);
    for (;;) { m++; if (m > 12) { m = 1; y++; } const iso = `${y}-${String(m).padStart(2, '0')}-01`; if (iso > X.end) break; ticks.push(iso); }
    const pitch = full ? 19 : 15;
    const lane = (name, list) => { const rows = [], pl = list.map(e => { const px = x(e.date); let r = rows.findIndex(v => px - v >= (full ? 1.8 : 1.5)); if (r < 0) r = rows.length; rows[r] = px; return [e, px, r]; }), h = Math.max(1, rows.length);
      return `<div class="tlc-lane">${name ? `<span class="ll">${name}</span>` : ''}<div class="plot" style="height:${h * pitch + 2}px">${pl.map(([e, px, r]) => `<button type="button" class="tlc-dot k-${e.kind}${(e.agreed || []).length ? ' has' : ''}" data-mo="${e.i}" data-cal aria-pressed="${S.mo === e.i}" style="left:${px}%;top:${r * pitch + 2}px" title="${tip(e)}" aria-label="${tip(e)}"></button>`).join('')}</div></div>`; };
    const of = (...k) => X.mo.filter(e => k.includes(e.kind));
    const pts = HIST.filter(h => h.date >= X.start && h.date <= X.end).map(h => [x(h.date), +(100 - LADDER.slice(3).reduce((a, s) => a + (h.counts[s] || 0), 0) / Math.max(1, h.total) * 100).toFixed(1)]);
    const prov = full && pts.length > 1 ? `<div class="tlc-lane"><span class="ll">Working in testing</span><div class="plot tlc-prov"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polyline class="p" points="${pts.map(p => p.join(',')).join(' ')}"/><polyline class="f" points="${pts[pts.length - 1].join(',')} 100,0"/></svg><span style="left:${pts[pts.length - 1][0]}%;top:${pts[pts.length - 1][1]}%">${Math.round(100 - pts[pts.length - 1][1])}%</span></div></div>` : '';
    return `<div class="scroll tlc-scroll${full ? '' : ' tight'}" tabindex="0" role="region" aria-label="Calendar, scrolls sideways"><div class="tlc-in" style="min-width:${Math.max(620, days(X.start, X.end) * 7)}px">
      <div class="tlc-over"><div class="tlc-fut" style="left:${x(NOWD)}%"></div><div class="tlc-cur" hidden></div><div class="tlc-nowl" style="left:${x(NOWD)}%"><span>Now ${short(NOWD)}</span></div></div>
      <div class="tlc-axis"><span style="left:0">${short(X.start)}</span>${ticks.map(t => `<span style="left:${x(t)}%">${day(t).split(' ')[1]}</span>`).join('')}<span class="e" style="left:100%">${short(X.end)}</span></div>
      <div class="tlc-phs">${X.phases.map(p => `<div class="tlc-ph ${p.state}" style="left:${x(p.from)}%;width:${(x(p.to) - x(p.from)).toFixed(2)}%" title="${esc(p.title + ', ' + short(p.from) + ' to ' + short(p.to))}"><span>${esc(p.title)}</span></div>`).join('')}</div>
      ${full ? `${S.meet ? lane('Meetings', of('meeting')) : ''}${lane('Code, week by week', of('code'))}${lane('Milestones and what is expected', of('milestone', 'now', 'forecast', 'finish'))}${prov}`
        : `${S.meet ? lane('', of('meeting')) : ''}${lane('', of('code', 'milestone', 'now', 'forecast', 'finish'))}`}</div></div>`;
  }
  const legend = () => `<span class="tl-legend">${S.meet ? '<span><i class="tlc-dot k-meeting has"></i>meeting</span>' : ''}<span><i class="tlc-dot k-code"></i>week of code</span><span><i class="tlc-dot k-milestone"></i>milestone</span><span><i class="tlc-dot k-forecast"></i>expected</span></span>`;
  /* the rail: every moment as one bar, in order. Tall and white is a meeting, short is a week of code, blue is now, outlined is expected. */
  const rail = () => { let last = -1; return `<div class="tld-rail">${X.mo.map(m => { const gap = last !== -1 && m.ph !== last && m.kind !== 'finish' ? ' gap' : ''; last = m.ph;
    return `<button type="button" class="k-${m.kind}${m.i > X.nowI ? ' fut' : ''}${gap}" data-mo="${m.i}" aria-pressed="${m.i === S.mo}" title="${tip(m)}" aria-label="${tip(m)}"></button>`; }).join('')}</div>`; };
  const railLegend = () => `<span class="tl-legend rl">${S.meet ? '<span><i class="k-meeting"></i>meeting</span>' : ''}<span><i class="k-code"></i>week of code</span><span><i class="k-milestone"></i>milestone</span><span><i class="fut"></i>expected</span></span>`;
  const phaseHead = (e, last) => { const p = X.phases[e.ph]; return p && e.ph !== last && e.kind !== 'finish' ? `<li class="ph ${p.state}${e.i > X.nowI ? ' fut' : ''}"><span>${esc(p.title)}</span></li>` : ''; };

  /* G and E. Logbook first: a strip stays at the top of the screen while the logbook scrolls under it. Every moment is
     one line. The open one shows its detail in place. Earlier and Later walk both at once.
     G puts D's rail in the strip. E, from the round before, puts the calendar there. */
  function E(top, lg, small) {
    if (S.mo == null) S.mo = X.nowI;
    let last = -1;
    const rows = X.mo.map(e => {
      const head = phaseHead(e, last), open = e.i === S.mo; last = e.ph;
      if (e.kind === 'now') return head + `<li class="mo now${open ? ' open' : ''}" data-row="${e.i}"><time>${short(e.date)}</time><i class="node"></i><div class="c"><p class="eyebrow">Now</p>${nowBody()}</div></li>`;
      return head + `<li class="mo k-${e.kind}${e.i > X.nowI ? ' fut' : ''}${open ? ' open' : ''}" data-row="${e.i}"><time>${short(e.date)}</time><i class="node"></i><div class="c"><button type="button" class="tle-h" data-mo="${e.i}" aria-expanded="${open}"><b>${esc(e.title)}</b>${count(e)}${guess(e)}${avs(e)}</button>${open ? `<div class="tl-body">${body(e)}</div>` : ''}</div></li>`;
    }).join('');
    const at = X.mo[S.mo], ph = at && X.phases[at.ph];
    return `<div class="tle-top${small ? ' small' : ''}">${top}<div class="tle-step">${nav()}<span class="where">${at ? `${S.mo + 1} of ${X.mo.length}${ph ? ' · ' + esc(ph.title) : ''}` : ''}</span>${lg}</div></div><ol class="tlb tle">${rows}</ol>`;
  }

  /* H and F. One moment first: everything on one screen. A strip across the top, every moment in a list at the left,
     the picked moment large at the right. Nothing scrolls except the list. H puts the rail in the strip, F the calendar. */
  function F_(top, lg) {
    if (S.mo == null || S.mo < 0) S.mo = X.nowI;
    let last = -1;
    const list = X.mo.map(e => { const p = X.phases[e.ph], head = p && e.ph !== last && e.kind !== 'finish' ? `<p class="ph">${esc(p.title)}</p>` : ''; last = e.ph;
      return head + `<button type="button" class="tlf-i k-${e.kind}${e.i > X.nowI ? ' fut' : ''}" data-mo="${e.i}" aria-pressed="${e.i === S.mo}"><time>${short(e.date)}</time><i class="node"></i><span class="t">${esc(e.title)}</span></button>`; }).join('');
    return `${top}<div class="tlf"><div class="tlf-list">${list}</div><div class="tlf-main"><div class="tle-step">${nav()}${lg}</div>${stage(X.mo[S.mo])}</div></div>`;
  }

  /* H. The pick of round 2, with its left side redrawn: the 21st.dev stepper in its own field. A step is one moment or a
     group of moments. A group opens in place, any number can be open at once, and two buttons at the top of the field
     open or close them all. */
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  function groups() {
    const nodes = []; let cur = null;
    const item = m => ({ i: m.i, kind: m.kind, date: short(m.date), title: m.title, note: (m.agreed || []).length ? m.agreed.length + ' agreed' : m.kind === 'forecast' ? 'assumption' : '' });
    X.mo.forEach(m => {
      if (m.kind === 'now') { cur = null; nodes.push({ key: 'now', title: 'Now', desc: day(NOWD), state: 'now', single: item(m), items: [] }); return; }
      if (m.kind === 'finish') { cur = null; nodes.push({ key: 'finish', title: 'Finish', desc: `${day(m.date)} · assumption`, state: 'future', single: item(m), items: [] }); return; }
      const fut = m.i > X.nowI, k = (fut ? 'x' : '') + (S.groupBy === 'week' ? 'w' + monday(m.date) : 'p' + m.ph);
      if (!cur || cur.key !== k) { cur = { key: k, state: fut ? 'future' : 'past', ph: m.ph, items: [], mo: [] }; nodes.push(cur); }
      cur.items.push(item(m)); cur.mo.push(m);
    });
    return nodes.map(n => {
      if (!n.mo) return n;
      const { mo, ph, ...out } = n;
      if (mo.length === 1) return { ...out, single: out.items[0], items: [], title: mo[0].title, desc: [short(mo[0].date), KIND[mo[0].kind][1], out.items[0].note].filter(Boolean).join(' · ') };
      const c = k => mo.filter(m => m.kind === k).length;
      const parts = [c('meeting') && plural(c('meeting'), 'meeting'), c('milestone') && plural(c('milestone'), 'milestone'), c('forecast') && c('forecast') + ' expected'];
      const a = mo[0].date, b = mo[mo.length - 1].date, week = mo.find(m => m.kind === 'code');
      if (S.groupBy === 'week') return { ...out, title: `Week of ${short(monday(a))}`, desc: [week && week.title, ...parts].filter(Boolean).join(' · ') };
      const p = X.phases[ph], code = c('code') && (c('code') === 1 ? '1 week of code' : c('code') + ' weeks of code');
      return { ...out, title: out.state === 'future' && ph === X.nowPh ? 'Expected next' : p ? p.title : 'Moments', desc: [a === b ? short(a) : `${short(a)} to ${short(b)}`, ...parts, code].filter(Boolean).join(' · ') };
    });
  }
  const stepBox = document.createElement('div'); stepBox.className = 'tlh-field tw';
  function H() {
    if (S.mo == null || S.mo < 0) S.mo = X.nowI;
    return `${rail()}<div class="tlf h"><div id="tlh-slot"></div><div class="tlf-main"><div class="tle-step">${nav()}${railLegend()}</div>${stage(X.mo[S.mo])}</div></div>`;
  }

  /* B. Logbook: one line down the page from the first talk to the finish. Read it by scrolling. */
  function B() {
    const keep = e => S.filter === 'all' || e.kind === S.filter || ['now', 'finish', 'forecast', 'milestone'].includes(e.kind);
    let last = -1;
    const items = X.mo.filter(keep).map(e => {
      const head = phaseHead(e, last); last = e.ph;
      if (e.kind === 'now') return head + `<li class="mo now" id="tlb-now"><time>${short(e.date)}</time><i class="node"></i><div class="c"><p class="eyebrow">Now</p>${nowBody()}</div></li>`;
      const ag = e.agreed || [];
      return head + `<li class="mo k-${e.kind}${e.i > X.nowI ? ' fut' : ''}"><time>${short(e.date)}</time><i class="node"></i><div class="c"><div class="h"><b>${esc(e.title)}</b>${guess(e)}${avs(e)}</div>
        ${ag.length ? lines(ag.slice(0, 2)) : ''}${ag.length > 2 ? `<details><summary class="more">${ag.length - 2} more agreed</summary>${lines(ag.slice(2))}</details>` : ''}
        ${e.note ? `<p class="n">${esc(e.note)}</p>` : ''}${e.basis ? `<p class="n">${esc(e.basis)}</p>` : ''}${e.kind === 'finish' && X.endInfo.target && S.meet ? `<p class="where">Asked for by ${day(X.endInfo.target.date)}</p>` : ''}</div></li>`;
    }).join('');
    const chip = (k, t) => `<button class="chip" type="button" data-tf="${k}" aria-pressed="${S.filter === k}">${t}</button>`;
    return `<div class="tlb-bar"><div class="chips">${chip('all', 'Everything')}${S.meet ? chip('meeting', 'Meetings') : ''}${chip('code', 'Code')}</div><button class="chip" type="button" data-tjump>Jump to now</button></div><ol class="tlb">${items}</ol>`;
  }

  /* C. Lanes on a calendar: phases, meetings, code and proof each get a lane. Pick a mark to read it underneath. */
  function C() {
    if (S.mo == null || S.mo < 0) S.mo = X.nowI;
    const e = X.mo[S.mo];
    return `${calendar(true)}<div class="tlc-read k-${e.kind}"><div class="hd">${ic(KIND[e.kind][0])}<span class="where">${KIND[e.kind][1]} · ${day(e.date)}</span>${guess(e)}${avs(e)}</div>${e.kind === 'now' ? '' : `<h3>${esc(e.title)}</h3>`}<div class="tl-body">${body(e)}</div></div>`;
  }

  /* D. One moment at a time: a real stepper. Earlier and Later walk the project as a story, starting at now. */
  function D() {
    if (S.mo == null || S.mo < 0) S.mo = X.nowI;
    return `${rail()}${stage(X.mo[S.mo])}<div class="tld-nav">${nav()}</div>`;
  }

  /* the switcher: a yellow bar that is plainly not part of the design under test */
  const bar = document.createElement('div'); bar.className = 'proto-bar'; app.appendChild(bar);
  /* G and E: the strip marks the logbook row that is at the top of the screen */
  let tick = 0;
  function follow() {
    tick = 0;
    const top = host.querySelector('.tle-step'), cur = host.querySelector('.tlc-cur'); if (!top) return;
    const edge = top.getBoundingClientRect().bottom + 30, r = [...host.querySelectorAll('[data-row]')].find(el => el.getBoundingClientRect().bottom > edge);
    if (!r) return;
    if (cur) { cur.hidden = false; cur.style.left = X.x(X.mo[+r.dataset.row].date) + '%'; }
    host.querySelectorAll('.tld-rail button').forEach(b => b.classList.toggle('cur', b.dataset.mo === r.dataset.row));
  }
  addEventListener('scroll', () => { if (!tick && app.dataset.view === 'timeline') tick = requestAnimationFrame(follow); }, { passive: true });
  function paint(keep) {
    const sc = host.querySelector('.tlc-scroll'), left = keep && sc ? sc.scrollLeft : null, li = host.querySelector('.tlf-list'), ltop = keep && li ? li.scrollTop : null, stop = stepBox.scrollTop;
    X = model();
    const cnt = k => X.mo.filter(m => m.kind === k).length;
    host.innerHTML = `<ul class="tl-facts"><li>Started ${day(X.start)}</li><li>Day ${days(X.start, NOWD)} of ${days(X.start, X.end)}</li><li>Finish ${day(X.end)}, assumed</li><li>${S.meet ? `From ${cnt('meeting')} meeting notes and git` : 'From git only. No meeting notes found.'}</li></ul><div class="tl-v tl-${S.v}">${({ G: () => E(rail(), railLegend(), true), H, L: () => F_(rail(), railLegend()), B, D, E: () => E(calendar(false), legend()), F: () => F_(calendar(false), legend()), C })[S.v]()}</div>`;
    const ns = host.querySelector('.tlc-scroll');
    if (ns) ns.scrollLeft = left != null ? left : Math.max(0, ns.scrollWidth * X.x(NOWD) / 100 - ns.clientWidth * 0.6);
    const nl = host.querySelector('.tlf-list'), on = nl && nl.querySelector('[aria-pressed="true"]');
    if (nl && on) { nl.scrollTop = ltop != null ? ltop : on.offsetTop - nl.clientHeight / 2; if (on.offsetTop < nl.scrollTop || on.offsetTop + on.offsetHeight > nl.scrollTop + nl.clientHeight) nl.scrollTop = on.offsetTop - nl.clientHeight / 2; }
    /* H: hand the groups to the stepper. A step or a pick on the rail opens the group that holds the moment and brings it into the field. */
    const slot = host.querySelector('#tlh-slot');
    if (slot && window.TimelineStepper) {
      const nodes = groups(), holder = nodes.find(n => !n.single && n.items.some(m => m.i === S.mo));
      if (S.auto && holder && !S.open.includes(holder.key)) S.open.push(holder.key);
      slot.replaceWith(stepBox);
      window.TimelineStepper.render(stepBox, { nodes, selected: S.mo, open: S.open, onSelect: i => { S.mo = i; paint(true); },
        onToggle: k => { S.open = S.open.includes(k) ? S.open.filter(x => x !== k) : S.open.concat(k); paint(true); },
        onAll: on => { S.open = on ? nodes.filter(n => !n.single).map(n => n.key) : []; paint(true); if (!on) stepBox.scrollTop = 0; } });
      stepBox.scrollTop = stop;
      const on = stepBox.querySelector('[data-picked]');
      if (on && S.auto) { const a = on.getBoundingClientRect(), b = stepBox.getBoundingClientRect(); if (a.top < b.top + 8 || a.bottom > b.bottom - 8) stepBox.scrollTop += a.top - b.top - b.height / 3; }
    }
    S.auto = false;
    /* E and G open at now, and a pick on the strip or a step brings its row to the top of the logbook */
    const row = (S.reveal || S.fresh) && host.querySelector(`[data-row="${S.mo}"]`);
    if (row && app.dataset.view === 'timeline') {
      const tt = host.querySelector('.tle-top'), pin = tt && getComputedStyle(tt).display === 'contents' ? host.querySelector('.tle-step') : tt;
      const under = pin ? (parseFloat(getComputedStyle(pin).top) || 0) + pin.offsetHeight : 0;
      scrollTo({ top: Math.max(0, row.getBoundingClientRect().top + scrollY - under - 14), behavior: S.fresh || matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      S.fresh = false;
    }
    S.reveal = false;
    follow();
    bar.innerHTML = `<div class="pb-row"><button type="button" data-pv="-1" aria-label="Previous variant">←</button><span class="pb-l"><b>${S.v}</b> · ${NAMES[S.v]}</span><button type="button" data-pv="1" aria-label="Next variant">→</button><button type="button" data-pm aria-pressed="${S.meet}">Preview: meeting notes ${S.meet ? 'on' : 'off'}</button>${S.v === 'H' ? `<button type="button" data-pgr>Groups: ${S.groupBy === 'week' ? 'weeks' : 'phases'}</button>` : ''}</div>
      <div class="pb-s">prototype bar, not part of the page · variant=${S.v} · meetings=${S.meet ? 'on' : 'off'}${S.v === 'H' ? ` · groups=${S.groupBy} · ${S.open.length} open` : ''} · ${cnt('meeting')} meetings, ${cnt('code')} weeks of code, ${cnt('milestone')} milestones, ${cnt('forecast')} expected · now ${NOWD} in "${X.phases[X.nowPh] ? X.phases[X.nowPh].title : ''}" · finish ${X.end}</div>`;
  }
  function sync() { try { const u = new URL(location.href); u.searchParams.set('variant', S.v); if (S.meet) u.searchParams.delete('meetings'); else u.searchParams.set('meetings', 'off'); if (S.groupBy === 'week') u.searchParams.set('groups', 'week'); else u.searchParams.delete('groups'); history.replaceState(null, '', u); } catch (e) { /* the switch still works */ } }
  function setV(d) { S.v = KEYS[(KEYS.indexOf(S.v) + d + KEYS.length) % KEYS.length]; S.mo = null; S.fresh = S.auto = true; sync(); scrollTo(0, 0); paint(); }
  bar.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.pv) return setV(+b.dataset.pv);
    if (b.dataset.pgr != null) { S.groupBy = S.groupBy === 'week' ? 'phase' : 'week'; S.open = []; S.auto = true; sync(); return paint(true); }
    S.meet = !S.meet; S.mo = null; S.open = []; S.fresh = S.auto = true; S.filter = 'all'; sync(); scrollTo(0, 0); paint(); });
  addEventListener('keydown', e => {
    if (app.dataset.view !== 'timeline' || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.target.closest && e.target.closest('input, textarea, select, [contenteditable]')) return;
    if (e.key === 'ArrowLeft') setV(-1); else if (e.key === 'ArrowRight') setV(1);
  });
  host.addEventListener('click', e => {
    const b = e.target.closest('[data-mo], [data-step], [data-tf], [data-tjump]'); if (!b) return;
    S.auto = b.dataset.mo != null || b.dataset.step != null;
    if (b.dataset.mo != null) { const i = +b.dataset.mo; S.reveal = !b.classList.contains('tle-h'); S.reveal = S.reveal && !!host.querySelector('.tle'); S.mo = host.querySelector('.tle') && i === S.mo && !S.reveal ? -1 : i; }
    else if (b.dataset.step != null) { S.mo = Math.max(0, Math.min(X.mo.length - 1, (S.mo < 0 ? X.nowI : S.mo) + +b.dataset.step)); S.reveal = true; }
    else if (b.dataset.tf != null) S.filter = b.dataset.tf;
    else { const n = document.getElementById('tlb-now'); if (n) n.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' }); return; }
    paint(true);
  });
  paint();
  /* the page can only scroll to now once the Timeline view is on screen */
  new MutationObserver(() => { if (app.dataset.view === 'timeline') paint(); }).observe(app, { attributes: true, attributeFilter: ['data-view'] });
})();
/* ===== end of prototype ===== */
