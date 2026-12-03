// Works out the Timeline from the map: every moment in order, the phases, the finish, and the steps of the stepper.
// build.mjs calls buildTimeline and hands the result to the page, which only draws it.
// Words: GLOSSARY.md in this skill's repository (moment, phase, weekly summary, milestone, expected, finish, assumption).

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const ORDER = ['none', 'progress', 'built', 'tested', 'live'];
export const tallyOf = m => {
  const counts = Object.fromEntries(ORDER.map(s => [s, 0]));
  (m.features || []).forEach(f => { if (f.status in counts) counts[f.status]++; });
  return { date: m.updated, total: (m.features || []).length, blocked: (m.features || []).filter(f => f.blocked).length, counts };
};
const DAY = 864e5;
export const isDate = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;
const addDays = (d, n) => new Date(Date.parse(d) + n * DAY).toISOString().slice(0, 10);
const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);
// The Monday that starts a date's week. A week of code is named by it.
export const monday = d => addDays(d, -((new Date(Date.parse(d)).getUTCDay() + 6) % 7));
const short = d => `${+d.slice(8, 10)} ${MONTHS[+d.slice(5, 7) - 1]}`;
const long = d => `${short(d)} ${d.slice(0, 4)}`;
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
// A feature counts as done when it works in testing or is proven live.
const done = h => (h.counts.tested || 0) + (h.counts.live || 0);
const LABEL = { meeting: 'Meeting', week: 'Week of code', milestone: 'Milestone', expected: 'Expected' };

// The finish date the pace gives: how fast features have reached testing lately, carried forward over the ones left.
// `history` is one tally per refresh, oldest first, as build.mjs reads it from the committed versions of the map.
export function pacedFinish(history, now, current) {
  const observations = history.filter(h => h.date <= now);
  const dates = new Map(observations.map(h => [h.date, h]));
  const pts = [...dates.values()].sort((a, b) => a.date.localeCompare(b.date));
  if (pts.length < 2) return { date: null, basis: 'Not enough history to work out a finish date because the map needs two refresh dates.' };
  const last = pts[pts.length - 1], snapshot = current || last, left = snapshot.total - done(snapshot);
  if (left <= 0) {
    let date = snapshot.date;
    for (let i = observations.length - 1; i >= 0; i--) {
      const point = observations[i];
      if (!point.total || done(point) < point.total) break;
      date = point.date;
    }
    return { date, basis: `${snapshot.total === 1 ? 'The only feature works' : 'All ' + plural(snapshot.total, 'feature') + ' work'} in testing.` };
  }
  // The pace of the last four weeks, or of the last two refreshes when the four weeks hold only one.
  const recent = pts.filter(h => Date.parse(last.date) - Date.parse(h.date) <= 28 * DAY);
  const first = recent.length > 1 ? recent[0] : pts[pts.length - 2];
  const days = daysBetween(first.date, last.date), gained = done(last) - done(first);
  const counts = `The number of features working in testing was ${done(first)} on ${long(first.date)} and ${done(last)} on ${long(last.date)}`;
  if (gained <= 0) return { date: null, basis: `${counts}, so there was no net increase to use for a finish date.` };
  const remainingDays = Math.ceil(left * days / gained);
  return { date: addDays(now, remainingDays), basis: `${counts}, so at that pace the remaining ${plural(left, 'feature')} would take about ${plural(remainingDays, 'day')}.` };
}

// Everything the Timeline view draws. Returns null for a map with no `timeline`.
export function buildTimeline(M, committed = []) {
  const tl = M.timeline;
  if (!tl || typeof tl !== 'object' || Array.isArray(tl)) return null;
  const now = M.updated, feats = M.features || [];
  const current = tallyOf(M);
  const observations = committed.filter(h => h.date <= now).sort((a, b) => a.date.localeCompare(b.date));
  const history = [...observations, current];

  // Moments that happened: one weekly summary per week of code, milestones, and what the map's `moments` hold.
  const mo = [];
  (tl.weeks || []).forEach(w => mo.push({ kind: 'week', date: w.date, week: w.week, title: w.title || plural(w.commits || 0, 'commit'), note: w.summary || '', who: w.who || [], features: w.features || [] }));
  if (isDate(tl.firstCommit)) mo.push({ kind: 'milestone', date: tl.firstCommit, title: 'First commit' });
  // A first is dated only when two maps saw it happen between them. A map that starts after it cannot date it.
  const firstSeen = test => { const i = history.findIndex(test); return i > 0 ? history[i].date : null; };
  const tested = firstSeen(h => done(h) > 0), live = M.hasLive === false ? null : firstSeen(h => (h.counts.live || 0) > 0);
  if (tested) mo.push({ kind: 'milestone', date: tested, title: 'First feature works in testing' });
  if (live) mo.push({ kind: 'milestone', date: live, title: 'First feature proven live' });
  const milestones = new Set(mo.filter(m => m.kind === 'milestone').map(m => m.title));
  for (const m of tl.moments || []) {
    if (m.kind === 'milestone' && milestones.has(m.title)) continue;
    if (m.kind === 'expected' && m.date < now) continue;
    mo.push({ ...m });
  }

  const finish = pacedFinish(observations, now, current);
  const end = finish.date;
  const start = tl.firstCommit || [now, ...mo.map(m => m.date)].sort()[0];
  const phases = [{ title: 'Building', from: start }];
  const built = history.find(h => h.total > 0 && (h.counts.none || 0) + (h.counts.progress || 0) === 0);
  let marker = null;
  if (built) phases.push({ title: 'Finishing', from: built.date });
  else {
    const open = feats.filter(f => f.status === 'none' || f.status === 'progress').length;
    marker = { kind: 'phase', when: 'Not started', title: 'Finishing', note: `Starts when every feature is at least built. ${open} ${open === 1 ? 'is' : 'are'} not built yet.` };
  }
  phases.forEach((p, i) => { p.to = phases[i + 1] ? phases[i + 1].from : end || now; p.state = p.to <= now && phases[i + 1] ? 'past' : p.from <= now ? 'now' : 'future'; });
  const phaseOf = d => { let k = 0; phases.forEach((p, i) => { if (p.from <= d) k = i; }); return k; };

  const nowM = { kind: 'now', date: now, title: 'Now' };
  const moments = [...mo, nowM, ...(marker ? [marker] : []), ...(end ? [{ kind: 'finish', date: end, title: 'Finish', basis: finish.basis }] : [])];
  const rank = { milestone: 0, meeting: 1, week: 2, now: 3, expected: 4, phase: 5, finish: 6 };
  const sortDate = m => m.date ?? end ?? now;
  moments.sort((a, b) => sortDate(a).localeCompare(sortDate(b)) || rank[a.kind] - rank[b.kind]);
  moments.forEach((m, i) => {
    m.i = i;
    m.ph = m.kind === 'phase' ? phases.length - 1 : phaseOf(m.date);
    if (m.date) m.when = m.kind === 'week' ? `Week of ${long(m.week)}` : long(m.date);
  });
  const nowI = moments.indexOf(nowM), nowPh = phaseOf(now);

  // The steps of the stepper: a phase that holds several moments is one step that opens, and a moment alone is its own step.
  const item = m => ({ i: m.i, kind: m.kind, date: m.date && short(m.date), title: m.title, note: m.kind === 'expected' ? 'assumption' : '' });
  const nodes = []; let cur = null;
  moments.forEach(m => {
    if (m.kind === 'now') { cur = null; nodes.push({ key: 'now', title: 'Now', desc: long(now), state: 'now', single: item(m), items: [] }); return; }
    if (m.kind === 'finish') { cur = null; nodes.push({ key: 'finish', title: 'Finish', desc: `${long(m.date)} · assumption`, state: m.i < nowI ? 'past' : 'future', single: item(m), items: [] }); return; }
    if (m.kind === 'phase') { cur = null; nodes.push({ key: 'phase', title: m.title, desc: m.when, state: 'future', single: item(m), items: [] }); return; }
    const later = m.i > nowI;
    if (!cur || cur.ph !== m.ph) { cur = { key: 'p' + m.i, state: later ? 'future' : 'past', ph: m.ph, mo: [] }; nodes.push(cur); }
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

  return { now, start, startText: long(start), day: daysBetween(start, now) + 1, days: end ? daysBetween(start, end) + 1 : null, moments, phases, nowI, nowPh,
    finish: { ...finish, text: end ? long(end) : null }, nodes: steps };
}

// What is wrong with a map's `timeline`, as a list of plain sentences. Empty when it is fine.
export function checkTimeline(M) {
  const tl = M.timeline, errs = [];
  if (tl == null) return errs;
  if (typeof tl !== 'object' || Array.isArray(tl)) return ['timeline: must be an object'];
  const featIds = new Set((M.features || []).map(f => f.id));
  const ids = (list, where) => {
    if (list == null) return;
    if (!Array.isArray(list)) errs.push(`${where}: features must be a list`);
    else for (const id of list) if (!featIds.has(id)) errs.push(`${where}: feature "${id}" does not exist`);
  };
  if (!isDate(M.updated)) errs.push('updated: must be a calendar date');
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
    strings(w.who, `${n}, who`); ids(w.features, n);
    if (w.wordsFor != null && (!Number.isInteger(w.wordsFor) || w.wordsFor < 1)) errs.push(`${n}: wordsFor must be a positive count`);
  });
  if (tl.moments != null && !Array.isArray(tl.moments)) errs.push('timeline, moments: must be a list');
  (Array.isArray(tl.moments) ? tl.moments : []).forEach((m, i) => {
    const n = `timeline, moments ${i + 1}${m && m.title ? ` (${m.title})` : ''}`;
    if (!m || !['meeting', 'milestone', 'expected'].includes(m.kind)) return errs.push(`${n}: kind must be meeting, milestone or expected`);
    if (!isDate(m.date)) errs.push(`${n}: date must be a date like 2026-11-12`);
    if (!(typeof m.title === 'string' && m.title.trim())) errs.push(`${n}: needs a title`);
    if (m.kind === 'expected' && !(typeof m.basis === 'string' && m.basis.trim())) errs.push(`${n}: an expected moment needs basis, the one thing it rests on`);
    for (const field of ['note', 'source', 'basis']) {
      if (m[field] != null && typeof m[field] !== 'string') errs.push(`${n}: ${field} must be text`);
    }
    strings(m.agreed, `${n}, agreed`); strings(m.who, `${n}, who`); ids(m.features, n);
  });
  return errs;
}
