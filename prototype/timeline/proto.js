/* ===== PROTOTYPE: Timeline view. Throwaway code, added to a copy of the template by prototype/timeline/make.mjs. =====
   Four variants of one Timeline view. ?variant=A|B|C|D picks one, ?meetings=off shows a project with no meeting notes.
   Reads M.timeline (phases, events, end) plus what the map already holds: people's work trails, history, features. */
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

  const KEYS = ['A', 'B', 'C', 'D'], NAMES = { A: 'Phase stepper', B: 'Logbook', C: 'Lanes on a calendar', D: 'One moment at a time' };
  const qs = new URLSearchParams(location.search), qv = (qs.get('variant') || 'A').toUpperCase();
  const S = { v: KEYS.includes(qv) ? qv : 'A', meet: qs.get('meetings') !== 'off', ph: null, mo: null, filter: 'all' };
  const T = iso => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
  const short = iso => day(iso).replace(/ \d{4}$/, '');
  const days = (a, b) => Math.round((T(b) - T(a)) / 864e5);
  const NOWD = M.updated;
  const KIND = { meeting: ['users', 'Meeting'], code: ['code', 'Code'], milestone: ['flag', 'Milestone'], forecast: ['clock', 'Expected'], now: ['pin', 'Now'], finish: ['flag', 'Finish'] };
  let X;

  /* one list of moments, oldest first: meetings and milestones from the map's timeline, code moments from the work trails, then now, what is expected, and the finish */
  function model() {
    const byDate = {};
    PEOPLE.forEach(p => (p.trail || []).forEach(t => {
      const e = byDate[t.date] || (byDate[t.date] = { date: t.date, kind: 'code', who: [], bits: [], features: [] });
      e.who.push(p.name); e.bits.push(...String(t.summary || '').split(/;\s*/).filter(Boolean)); e.features.push(...(t.features || []));
    }));
    const code = Object.values(byDate).filter(e => e.bits.length).map(e => ({ ...e, who: [...new Set(e.who)], features: [...new Set(e.features)], title: e.bits[0].replace(/\.$/, '') + (e.bits.length > 1 ? `, and ${e.bits.length - 1} more` : '') }));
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
    phases.forEach((p, i) => { p.mo = mo.filter(m => m.ph === i && m.kind !== 'finish'); p.meet = p.mo.filter(m => m.kind === 'meeting').length; });
    return { mo, phases, start, end: endDate, endInfo: end, nowI: mo.indexOf(now), nowPh: phaseOf(NOWD) };
  }

  /* small pieces every variant uses */
  const avs = e => (e.who || []).length ? `<span class="ini tl-who" title="${esc(e.who.join(', '))}">${e.who.slice(0, 4).map(n => `<i class="av">${esc(init(n))}</i>`).join('')}</span>` : '';
  const guess = e => (e.kind === 'forecast' || e.kind === 'finish') ? '<span class="badge tl-guess">Assumption</span>' : '';
  const lines = list => `<ul class="tl-agreed">${list.map(a => `<li>${esc(a)}</li>`).join('')}</ul>`;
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
    return `${(e.agreed || []).length ? `<p class="where">Agreed</p>${lines(e.agreed)}` : ''}${e.note ? `<p>${esc(e.note)}</p>` : ''}${e.basis ? `<p>${esc(e.basis)}</p>` : ''}
      ${e.kind === 'code' && e.bits.length > 1 ? lines(e.bits.slice(1)) : ''}${feats(e)}${e.source ? `<p class="where">${esc(e.source)}</p>` : ''}`;
  }

  /* A. Phase stepper: the lifecycle as five or six steps across the page. Pick a step to open what happened in it. */
  const row = e => `<details class="tl-row k-${e.kind}"><summary><time>${short(e.date)}</time>${ic(KIND[e.kind][0])}<span class="t">${esc(e.title)}</span>${(e.agreed || []).length ? `<span class="tl-n">${e.agreed.length} agreed</span>` : ''}${guess(e)}${avs(e)}</summary><div class="tl-body">${body(e)}</div></details>`;
  function A() {
    if (S.ph == null) S.ph = X.nowPh;
    const P = X.phases, sel = S.ph === 'fin' ? null : P[S.ph];
    const steps = P.map((p, i) => `<li class="${p.state}"><button type="button" data-ph="${i}" aria-pressed="${S.ph === i}"><i class="dot"></i><b>${esc(p.title)}</b><span>${short(p.from)}</span>${p.state === 'now' ? '<em>Now</em>' : `<span>${p.state === 'future' ? 'assumed' : p.meet ? p.meet + (p.meet === 1 ? ' meeting' : ' meetings') : days(p.from, p.to) + ' days'}</span>`}</button></li>`).join('')
      + `<li class="future fin"><button type="button" data-ph="fin" aria-pressed="${S.ph === 'fin'}"><i class="dot"></i><b>Finish</b><span>${short(X.end)}</span><span>assumed</span></button></li>`;
    let panel;
    if (!sel) panel = `<div class="tla-head"><h3>Finish</h3><span class="where">${day(X.end)}</span>${guess({ kind: 'finish' })}</div><div class="tl-body">${body(X.mo[X.mo.length - 1])}</div>`;
    else {
      const head = `<div class="tla-head"><h3>${esc(sel.title)}</h3><span class="where">${short(sel.from)} to ${short(sel.to)} · ${days(sel.from, sel.to)} days</span>${sel.state === 'future' ? guess({ kind: 'forecast' }) : ''}</div>`;
      if (sel.state === 'now') {
        const before = sel.mo.filter(m => m.i < X.nowI).reverse(), after = sel.mo.filter(m => m.i > X.nowI);
        panel = `${head}<div class="tla-now"><p class="eyebrow">Now · ${day(NOWD)}</p>${nowBody()}</div>${after.length ? `<p class="where tla-lab">Expected next</p>${after.map(row).join('')}` : ''}${before.length ? `<p class="where tla-lab">So far in this phase, newest first</p>${before.map(row).join('')}` : ''}`;
      } else panel = head + (sel.mo.map(row).join('') || '<p class="muted">Nothing recorded in this phase.</p>');
    }
    return `<ol class="tla-steps" style="--n:${P.length + 1}">${steps}</ol><div class="tla-panel">${panel}</div>`;
  }

  /* B. Logbook: one line down the page from the first talk to the finish. Read it by scrolling. */
  function B() {
    const keep = e => S.filter === 'all' || e.kind === S.filter || ['now', 'finish', 'forecast', 'milestone'].includes(e.kind);
    let last = -1;
    const items = X.mo.filter(keep).map(e => {
      const p = X.phases[e.ph], head = p && e.ph !== last && e.kind !== 'finish' ? `<li class="ph ${p.state}${e.i > X.nowI ? ' fut' : ''}"><span>${esc(p.title)}</span></li>` : ''; last = e.ph;
      if (e.kind === 'now') return head + `<li class="mo now" id="tlb-now"><time>${short(e.date)}</time><i class="node"></i><div class="c"><p class="eyebrow">Now</p>${nowBody()}</div></li>`;
      const ag = e.kind === 'code' ? [] : (e.agreed || []);
      return head + `<li class="mo k-${e.kind}${e.i > X.nowI ? ' fut' : ''}"><time>${short(e.date)}</time><i class="node"></i><div class="c"><div class="h"><b>${esc(e.title)}</b>${guess(e)}${avs(e)}</div>
        ${ag.length ? lines(ag.slice(0, 2)) : ''}${ag.length > 2 ? `<details><summary class="more">${ag.length - 2} more agreed</summary>${lines(ag.slice(2))}</details>` : ''}
        ${e.note ? `<p class="n">${esc(e.note)}</p>` : ''}${e.basis ? `<p class="n">${esc(e.basis)}</p>` : ''}${e.kind === 'finish' && X.endInfo.target && S.meet ? `<p class="where">Asked for by ${day(X.endInfo.target.date)}</p>` : ''}</div></li>`;
    }).join('');
    const chip = (k, t) => `<button class="chip" type="button" data-tf="${k}" aria-pressed="${S.filter === k}">${t}</button>`;
    return `<div class="tlb-bar"><div class="chips">${chip('all', 'Everything')}${S.meet ? chip('meeting', 'Meetings') : ''}${chip('code', 'Code')}</div><button class="chip" type="button" data-tjump>Jump to now</button></div><ol class="tlb">${items}</ol>`;
  }

  /* C. Lanes on a calendar: true distances in time. Phases, meetings, code and proof each get a lane, with a line at now. */
  function C() {
    if (S.mo == null) S.mo = X.nowI;
    const span = Math.max(1, T(X.end) - T(X.start)), x = d => +((T(d) - T(X.start)) / span * 100).toFixed(2);
    const ticks = []; let y = +X.start.slice(0, 4), m = +X.start.slice(5, 7);
    for (;;) { m++; if (m > 12) { m = 1; y++; } const iso = `${y}-${String(m).padStart(2, '0')}-01`; if (iso > X.end) break; ticks.push(iso); }
    const place = list => { const rows = []; return list.map(e => { const px = x(e.date); let r = rows.findIndex(v => px - v >= 1.8); if (r < 0) r = rows.length; rows[r] = px; return [e, px, r]; }); };
    const lane = (name, list) => { const pl = place(list), h = Math.max(1, ...pl.map(p => p[2] + 1));
      return `<div class="tlc-lane"><span class="ll">${name}</span><div class="plot" style="height:${h * 19 + 2}px">${pl.map(([e, px, r]) => `<button type="button" class="tlc-dot k-${e.kind}${(e.agreed || []).length ? ' has' : ''}" data-mo="${e.i}" aria-pressed="${S.mo === e.i}" style="left:${px}%;top:${r * 19 + 2}px" title="${esc(short(e.date) + ' · ' + e.title)}" aria-label="${esc(short(e.date) + ', ' + e.title)}"></button>`).join('')}</div></div>`; };
    const of = (...k) => X.mo.filter(e => k.includes(e.kind));
    const pts = HIST.filter(h => h.date >= X.start && h.date <= X.end).map(h => [x(h.date), +(100 - LADDER.slice(3).reduce((a, s) => a + (h.counts[s] || 0), 0) / Math.max(1, h.total) * 100).toFixed(1)]);
    const prov = pts.length > 1 ? `<div class="tlc-lane"><span class="ll">Working in testing</span><div class="plot tlc-prov"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polyline class="p" points="${pts.map(p => p.join(',')).join(' ')}"/><polyline class="f" points="${pts[pts.length - 1].join(',')} 100,0"/></svg><span style="left:${pts[pts.length - 1][0]}%;top:${pts[pts.length - 1][1]}%">${Math.round(100 - pts[pts.length - 1][1])}%</span></div></div>` : '';
    const e = X.mo[S.mo];
    return `<div class="scroll tlc-scroll" tabindex="0" role="region" aria-label="Timeline, scrolls sideways"><div class="tlc-in" style="min-width:${Math.max(620, days(X.start, X.end) * 7)}px">
      <div class="tlc-over"><div class="tlc-fut" style="left:${x(NOWD)}%"></div><div class="tlc-nowl" style="left:${x(NOWD)}%"><span>Now ${short(NOWD)}</span></div></div>
      <div class="tlc-axis"><span style="left:0">${short(X.start)}</span>${ticks.map(t => `<span style="left:${x(t)}%">${day(t).split(' ')[1]}</span>`).join('')}<span class="e" style="left:100%">${short(X.end)}</span></div>
      <div class="tlc-phs">${X.phases.map(p => `<div class="tlc-ph ${p.state}" style="left:${x(p.from)}%;width:${(x(p.to) - x(p.from)).toFixed(2)}%" title="${esc(p.title + ', ' + short(p.from) + ' to ' + short(p.to))}"><span>${esc(p.title)}</span></div>`).join('')}</div>
      ${S.meet ? lane('Meetings', of('meeting')) : ''}${lane('Code', of('code'))}${lane('Milestones and what is expected', of('milestone', 'now', 'forecast', 'finish'))}${prov}</div></div>
      <div class="tlc-read k-${e.kind}"><div class="hd">${ic(KIND[e.kind][0])}<span class="where">${KIND[e.kind][1]} · ${day(e.date)}</span>${guess(e)}${avs(e)}</div>${e.kind === 'now' ? '' : `<h3>${esc(e.title)}</h3>`}<div class="tl-body">${body(e)}</div></div>`;
  }

  /* D. One moment at a time: a real stepper. Earlier and Later walk the project as a story, starting at now. */
  function D() {
    if (S.mo == null) S.mo = X.nowI;
    const e = X.mo[S.mo], n = X.mo.length, ph = X.phases[e.ph];
    const near = e.kind === 'meeting' ? X.mo.filter(m => m.kind === 'code' && Math.abs(days(m.date, e.date)) <= 3) : [];
    return `<div class="tld-rail">${X.mo.map(m => `<button type="button" class="k-${m.kind}${m.i > X.nowI ? ' fut' : ''}" data-mo="${m.i}" aria-pressed="${m.i === S.mo}" title="${esc(short(m.date) + ' · ' + m.title)}" aria-label="${esc(short(m.date) + ', ' + m.title)}"></button>`).join('')}</div>
      <div class="tld-stage k-${e.kind}"><p class="eyebrow">${S.mo + 1} of ${n}${ph ? ' · ' + esc(ph.title) : ''}</p>
        <div class="tld-kind">${ic(KIND[e.kind][0])}<span>${KIND[e.kind][1]} · ${day(e.date)}</span>${guess(e)}${avs(e)}</div>
        <h3 class="tld-title">${esc(e.kind === 'now' ? 'Where the project stands' : e.title)}</h3><div class="tl-body">${body(e)}</div>
        ${near.length ? `<p class="where">In the code that week</p>${lines(near.map(m => m.title))}` : ''}</div>
      <div class="tld-nav"><button class="btn ghost" type="button" data-step="-1"${S.mo ? '' : ' disabled'}>Earlier</button><button class="btn ghost" type="button" data-mo="${X.nowI}">Now</button><button class="btn" type="button" data-step="1"${S.mo < n - 1 ? '' : ' disabled'}>Later</button></div>`;
  }

  /* the switcher: a yellow bar that is plainly not part of the design under test */
  const bar = document.createElement('div'); bar.className = 'proto-bar'; app.appendChild(bar);
  function paint(keep) {
    const sc = host.querySelector('.tlc-scroll'), left = keep && sc ? sc.scrollLeft : null;
    X = model();
    const cnt = k => X.mo.filter(m => m.kind === k).length;
    host.innerHTML = `<ul class="tl-facts"><li>Started ${day(X.start)}</li><li>Day ${days(X.start, NOWD)} of ${days(X.start, X.end)}</li><li>Finish ${day(X.end)}, assumed</li><li>${S.meet ? `From ${cnt('meeting')} meeting notes and git` : 'From git only. No meeting notes found.'}</li></ul><div class="tl-v tl-${S.v}">${({ A, B, C, D })[S.v]()}</div>`;
    const ns = host.querySelector('.tlc-scroll');
    if (ns) ns.scrollLeft = left != null ? left : Math.max(0, ns.scrollWidth * (T(NOWD) - T(X.start)) / Math.max(1, T(X.end) - T(X.start)) - ns.clientWidth * 0.6);
    bar.innerHTML = `<div class="pb-row"><button type="button" data-pv="-1" aria-label="Previous variant">←</button><span class="pb-l"><b>${S.v}</b> · ${NAMES[S.v]}</span><button type="button" data-pv="1" aria-label="Next variant">→</button><button type="button" data-pm aria-pressed="${S.meet}">Meeting notes ${S.meet ? 'on' : 'off'}</button></div>
      <div class="pb-s">prototype · variant=${S.v} · meetings=${S.meet ? 'on' : 'off'} · ${cnt('meeting')} meetings, ${cnt('code')} code, ${cnt('milestone')} milestones, ${cnt('forecast')} expected · now ${NOWD} in "${X.phases[X.nowPh] ? X.phases[X.nowPh].title : ''}" · finish ${X.end}</div>`;
  }
  function sync() { try { const u = new URL(location.href); u.searchParams.set('variant', S.v); if (S.meet) u.searchParams.delete('meetings'); else u.searchParams.set('meetings', 'off'); history.replaceState(null, '', u); } catch (e) { /* the switch still works */ } }
  function setV(d) { S.v = KEYS[(KEYS.indexOf(S.v) + d + KEYS.length) % KEYS.length]; S.ph = S.mo = null; sync(); paint(); scrollTo(0, 0); }
  bar.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.pv) return setV(+b.dataset.pv);
    S.meet = !S.meet; S.ph = S.mo = null; S.filter = 'all'; sync(); paint(); });
  addEventListener('keydown', e => {
    if (app.dataset.view !== 'timeline' || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.target.closest && e.target.closest('input, textarea, select, [contenteditable]')) return;
    if (e.key === 'ArrowLeft') setV(-1); else if (e.key === 'ArrowRight') setV(1);
  });
  host.addEventListener('click', e => {
    const b = e.target.closest('[data-ph], [data-mo], [data-step], [data-tf], [data-tjump]'); if (!b) return;
    if (b.dataset.ph != null) S.ph = b.dataset.ph === 'fin' ? 'fin' : +b.dataset.ph;
    else if (b.dataset.mo != null) S.mo = +b.dataset.mo;
    else if (b.dataset.step != null) S.mo = Math.max(0, Math.min(X.mo.length - 1, S.mo + +b.dataset.step));
    else if (b.dataset.tf != null) S.filter = b.dataset.tf;
    else { const n = document.getElementById('tlb-now'); if (n) n.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' }); return; }
    paint(true);
  });
  paint();
  /* the calendar can only scroll to now once its view is on screen */
  new MutationObserver(() => { if (app.dataset.view === 'timeline' && S.v === 'C') paint(); }).observe(app, { attributes: true, attributeFilter: ['data-view'] });
})();
/* ===== end of prototype ===== */
