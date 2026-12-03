// Works out the Timeline from the map: every moment in order, the phases, the finish, and the steps of the stepper.
// build.mjs calls buildTimeline and hands the result to the page, which only draws it.
// Words: GLOSSARY.md in this skill's repository (moment, phase, weekly summary, milestone, expected, finish, assumption).

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY = 864e5;
export const isDate = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + 'T00:00:00Z'));
const T = d => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
const addDays = (d, n) => new Date(T(d) + n * DAY).toISOString().slice(0, 10);
const daysBetween = (a, b) => Math.round((T(b) - T(a)) / DAY);
// The Monday that starts a date's week. A week of code is named by it.
export const monday = d => addDays(d, -((new Date(T(d)).getUTCDay() + 6) % 7));
const short = d => `${+d.slice(8, 10)} ${MONTHS[+d.slice(5, 7) - 1]}`;
const long = d => `${short(d)} ${d.slice(0, 4)}`;
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
// A feature counts as done when it works in testing or is proven live.
const done = h => (h.counts.tested || 0) + (h.counts.live || 0);
const LABEL = { meeting: 'Meeting', week: 'Week of code', milestone: 'Milestone', expected: 'Expected' };

// The finish date the pace gives: how fast features have reached testing lately, carried forward over the ones left.
// `history` is one tally per refresh, oldest first, as build.mjs reads it from the committed versions of the map.
export function pacedFinish(history, now) {
  const pts = (history || []).filter(h => h && isDate(h.date) && h.date <= now && h.counts);
  if (pts.length < 2) return { date: null, basis: 'Not enough history to work out a finish date. It needs two refreshes of the map.' };
  const last = pts[pts.length - 1], left = last.total - done(last);
  if (left <= 0) return { date: last.date, basis: `All ${plural(last.total, 'feature')} work in testing.` };
  // The pace of the last four weeks, or of the last two refreshes when the four weeks hold only one.
  const recent = pts.filter(h => T(last.date) - T(h.date) <= 28 * DAY);
  const first = recent.length > 1 ? recent[0] : pts[pts.length - 2];
  const days = daysBetween(first.date, last.date), gained = done(last) - done(first);
  if (days <= 0 || gained <= 0) return { date: null, basis: `No feature has reached testing since ${long(first.date)}, so no finish date can be worked out.` };
  const perWeek = gained / days * 7, date = addDays(now, Math.ceil(left / (gained / days)));
  const rate = perWeek >= 10 ? String(Math.round(perWeek)) : String(Math.round(perWeek * 10) / 10);
  return { date, basis: `${done(last)} of ${plural(last.total, 'feature')} work in testing. Since ${short(first.date)} about ${rate} a week ${rate === '1' ? 'has' : 'have'} reached testing, so the other ${left} ${left === 1 ? 'needs' : 'need'} until about ${long(date)}.` };
}

// Everything the Timeline view draws. Returns null for a map with no `timeline`.
export function buildTimeline(M, history = []) {
  const tl = M.timeline;
  if (!tl || typeof tl !== 'object' || Array.isArray(tl)) return null;
  const now = M.updated, feats = M.features || [];

  // Moments that happened: one weekly summary per week of code, milestones, and what the map's `moments` hold.
  const mo = [];
  (tl.weeks || []).forEach(w => mo.push({ kind: 'week', date: w.date, week: w.week, title: w.title || plural(w.commits || 0, 'commit'), note: w.summary || '', who: w.who || [], features: w.features || [] }));
  if (isDate(tl.firstCommit)) mo.push({ kind: 'milestone', date: tl.firstCommit, title: 'First commit' });
  // A first is dated only when two maps saw it happen between them. A map that starts after it cannot date it.
  const firstSeen = test => { const i = history.findIndex(test); return i > 0 ? history[i].date : null; };
  const tested = firstSeen(h => done(h) > 0), live = M.hasLive === false ? null : firstSeen(h => (h.counts.live || 0) > 0);
  if (tested) mo.push({ kind: 'milestone', date: tested, title: 'First feature works in testing' });
  if (live) mo.push({ kind: 'milestone', date: live, title: 'First feature proven live' });
  (tl.moments || []).forEach(m => mo.push({ ...m }));
  const rank = { milestone: 0, meeting: 1, week: 2, expected: 3 };
  mo.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : rank[a.kind] - rank[b.kind]));
  const past = mo.filter(m => m.kind !== 'expected' && m.date <= now), future = mo.filter(m => m.kind === 'expected' || m.date > now);

  // The finish: a date someone stated, or else the date the pace gives. Both are assumptions.
  const paced = pacedFinish(history, now), stated = tl.finish && tl.finish.stated && isDate(tl.finish.stated.date) ? tl.finish.stated : null;
  const end = stated && stated.date >= now ? stated.date : paced.date ? (paced.date > now ? paced.date : now) : null;
  const finish = { date: end, basis: stated && stated.date === end ? `${stated.by ? stated.by + ' gave' : 'Someone gave'} this date${stated.source ? ` (${stated.source})` : ''}.` : paced.basis, stated, paced };

  // Phases. The map's own win. Without them there are two: Building from the first commit, and Finishing from the
  // first refresh where every feature was at least built. Until that day Finishing is a step that is still expected.
  let phases = (tl.phases || []).filter(p => p && p.title && isDate(p.from)).map(p => ({ title: p.title, from: p.from })).sort((a, b) => (a.from < b.from ? -1 : 1));
  let marker = null;
  const start = [tl.firstCommit, past[0] && past[0].date, phases[0] && phases[0].from, now].filter(isDate).sort()[0];
  if (!phases.length) {
    phases = [{ title: 'Building', from: start }];
    const built = history.find(h => h.total > 0 && (h.counts.none || 0) + (h.counts.progress || 0) === 0);
    const open = feats.filter(f => f.status === 'none' || f.status === 'progress').length;
    if (built && built.date > start && built.date <= now) phases.push({ title: 'Finishing', from: built.date });
    else if (open) marker = { kind: 'phase', date: end || now, title: 'Finishing', note: `Starts when every feature is at least built. ${open} ${open === 1 ? 'is' : 'are'} not built yet.` };
  }
  phases[0].from = start;
  phases.forEach((p, i) => { p.to = phases[i + 1] ? phases[i + 1].from : end || now; p.state = p.to <= now && phases[i + 1] ? 'past' : p.from <= now ? 'now' : 'future'; });
  const phaseOf = d => { let k = 0; phases.forEach((p, i) => { if (p.from <= d) k = i; }); return k; };

  const nowM = { kind: 'now', date: now, title: 'Now' };
  const moments = [...past, nowM, ...future, ...(marker ? [marker] : []), ...(end ? [{ kind: 'finish', date: end, title: 'Finish', basis: finish.basis }] : [])];
  moments.forEach((m, i) => { m.i = i; m.ph = m.kind === 'finish' || m.kind === 'phase' ? phases.length - 1 : phaseOf(m.date); m.when = m.kind === 'week' ? `Week of ${long(m.week)}` : long(m.date); });
  const nowI = moments.indexOf(nowM), nowPh = phaseOf(now);

  // The steps of the stepper: a phase that holds several moments is one step that opens, and a moment alone is its own step.
  const item = m => ({ i: m.i, kind: m.kind, date: short(m.date), title: m.title, note: (m.agreed || []).length ? `${m.agreed.length} agreed` : m.kind === 'expected' ? 'assumption' : '' });
  const nodes = []; let cur = null;
  moments.forEach(m => {
    if (m.kind === 'now') { cur = null; nodes.push({ key: 'now', title: 'Now', desc: long(now), state: 'now', single: item(m), items: [] }); return; }
    if (m.kind === 'finish') { cur = null; nodes.push({ key: 'finish', title: 'Finish', desc: `${long(m.date)} · assumption`, state: 'future', single: item(m), items: [] }); return; }
    if (m.kind === 'phase') { cur = null; nodes.push({ key: 'phase', title: m.title, desc: 'Not started', state: 'future', single: item(m), items: [] }); return; }
    const later = m.i > nowI, key = (later ? 'x' : '') + 'p' + m.ph;
    if (!cur || cur.key !== key) { cur = { key, state: later ? 'future' : 'past', ph: m.ph, mo: [] }; nodes.push(cur); }
    cur.mo.push(m);
  });
  const steps = nodes.map(n => {
    if (!n.mo) return n;
    const { mo: ms, ph, ...out } = n, count = k => ms.filter(m => m.kind === k).length;
    if (ms.length === 1) { const m = ms[0], it = item(m); return { ...out, single: it, items: [], title: m.title, desc: [short(m.date), LABEL[m.kind], it.note].filter(Boolean).join(' · ') }; }
    const a = ms[0].date, b = ms[ms.length - 1].date;
    const parts = [a === b ? short(a) : `${short(a)} to ${short(b)}`, count('meeting') && plural(count('meeting'), 'meeting'), count('milestone') && plural(count('milestone'), 'milestone'),
      count('expected') && `${count('expected')} expected`, count('week') && (count('week') === 1 ? '1 week of code' : `${count('week')} weeks of code`)];
    return { ...out, items: ms.map(item), title: out.state === 'future' && ph === nowPh ? 'Expected next' : phases[ph].title, desc: parts.filter(Boolean).join(' · ') };
  });

  const meetings = moments.filter(m => m.kind === 'meeting').length;
  return { now, start, startText: long(start), day: daysBetween(start, now) + 1, days: end ? daysBetween(start, end) + 1 : null, meetings, moments, phases, nowI, nowPh,
    finish: { ...finish, text: end ? long(end) : null }, nodes: steps };
}

// What is wrong with a map's `timeline`, as a list of plain sentences. Empty when it is fine.
export function checkTimeline(M) {
  const tl = M.timeline, errs = [];
  if (tl == null) return errs;
  if (typeof tl !== 'object' || Array.isArray(tl)) return ['timeline: must be an object'];
  const featIds = new Set((M.features || []).map(f => f.id));
  const ids = (list, where) => (list || []).forEach(id => { if (!featIds.has(id)) errs.push(`${where}: feature "${id}" does not exist`); });
  const strings = (v, where) => { if (v != null && !(Array.isArray(v) && v.every(x => typeof x === 'string' && x.trim()))) errs.push(`${where}: must be a list of text`); };
  if (tl.firstCommit != null && !isDate(tl.firstCommit)) errs.push('timeline, firstCommit: must be a date like 2026-11-12');
  if (tl.weeks != null && !Array.isArray(tl.weeks)) errs.push('timeline, weeks: must be a list');
  const seen = new Set();
  (Array.isArray(tl.weeks) ? tl.weeks : []).forEach((w, i) => {
    const n = `timeline, weeks ${i + 1}${w && w.week ? ` (${w.week})` : ''}`;
    if (!w || !isDate(w.week) || monday(w.week) !== w.week) return errs.push(`${n}: week must be the date of a Monday`);
    if (seen.has(w.week)) errs.push(`${n}: this week is listed twice`); seen.add(w.week);
    if (!isDate(w.date) || monday(w.date) !== w.week) errs.push(`${n}: date must be a day in that week`);
    if (!Number.isInteger(w.commits) || w.commits < 1) errs.push(`${n}: commits must be a count of 1 or more`);
    if (w.title != null && !(typeof w.title === 'string' && w.title.trim())) errs.push(`${n}: title must be text`);
    if (w.summary != null && typeof w.summary !== 'string') errs.push(`${n}: summary must be text`);
    strings(w.who, `${n}, who`); if (Array.isArray(w.features)) ids(w.features, n);
  });
  if (tl.moments != null && !Array.isArray(tl.moments)) errs.push('timeline, moments: must be a list');
  (Array.isArray(tl.moments) ? tl.moments : []).forEach((m, i) => {
    const n = `timeline, moments ${i + 1}${m && m.title ? ` (${m.title})` : ''}`;
    if (!m || !['meeting', 'milestone', 'expected'].includes(m.kind)) return errs.push(`${n}: kind must be meeting, milestone or expected`);
    if (!isDate(m.date)) errs.push(`${n}: date must be a date like 2026-11-12`);
    if (!(typeof m.title === 'string' && m.title.trim())) errs.push(`${n}: needs a title`);
    if (m.kind === 'expected' && !(typeof m.basis === 'string' && m.basis.trim())) errs.push(`${n}: an expected moment needs basis, the one thing it rests on`);
    strings(m.agreed, `${n}, agreed`); strings(m.who, `${n}, who`); if (Array.isArray(m.features)) ids(m.features, n);
  });
  if (tl.phases != null && !Array.isArray(tl.phases)) errs.push('timeline, phases: must be a list');
  (Array.isArray(tl.phases) ? tl.phases : []).forEach((p, i) => {
    if (!p || !(typeof p.title === 'string' && p.title.trim()) || !isDate(p.from)) errs.push(`timeline, phases ${i + 1}: needs a title and from, the date it starts`);
  });
  const froms = (Array.isArray(tl.phases) ? tl.phases : []).map(p => p && p.from).filter(isDate);
  if (new Set(froms).size !== froms.length) errs.push('timeline, phases: two phases start on the same date');
  const st = tl.finish && tl.finish.stated;
  if (st != null && !isDate(st.date)) errs.push('timeline, finish, stated: needs date, a date like 2026-11-12');
  return errs;
}
