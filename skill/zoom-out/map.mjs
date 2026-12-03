#!/usr/bin/env node
// The cheap half of a refresh: everything that can be computed, so the agent reads and writes only what changed.
// Run from the repo root.
//   node map.mjs scan [--all]      stamp today's date, fill people, trail, now, runBy, work.branch and the timeline's weeks from git, print the worklist
//   node map.mjs show <id|top> ..  print those features (or the top-level fields) without opening the whole map
//   node map.mjs apply <patch>     merge a small patch file into the map
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { monday } from './timeline.mjs';

const [cmd, ...rest] = process.argv.slice(2);
const flags = rest.filter(a => a.startsWith('--')), args = rest.filter(a => !a.startsWith('--'));
const root = resolve('.');
const mapPath = join(root, 'system-map', 'map.json');
const die = m => { console.error(m); process.exit(1); };
if (!['scan', 'show', 'apply'].includes(cmd)) die('Usage: node map.mjs scan [--all] | show <id|top> ... | apply <patch.json>');
if (!existsSync(mapPath)) die(`No map at ${mapPath}. Run from the repo root.`);
let M;
try { M = JSON.parse(readFileSync(mapPath, 'utf8')); } catch (e) { die(`map.json is not valid JSON: ${e.message}`); }
const save = () => writeFileSync(mapPath, JSON.stringify(M, null, 2) + '\n');
const now = new Date();
const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
const feats = M.features || (M.features = []);
const byId = Object.fromEntries(feats.map(f => [f.id, f]));

// ---------------------------------------------------------------- show
if (cmd === 'show') {
  const out = {};
  args.forEach(a => {
    if (a === 'top') { const { features, people, parts, links, flows, ...top } = M; out.top = top; }
    else out[a] = byId[a] || 'no such feature';
  });
  console.log(JSON.stringify(out, null, 1));
  process.exit(0);
}

// ---------------------------------------------------------------- apply
if (cmd === 'apply') {
  if (!args[0]) die('apply needs a patch file');
  let P;
  try { P = JSON.parse(readFileSync(resolve(args[0]), 'utf8')); } catch (e) { die(`Patch is not valid JSON: ${e.message}`); }
  const merge = (obj, patch) => Object.entries(patch).forEach(([k, v]) => { if (v === null) delete obj[k]; else obj[k] = v; });
  const unknown = [...Object.keys(P.features || {}), ...(P.rechecked || []), ...(P.remove || [])].filter(id => !byId[id]);
  if (unknown.length) die(`Patch names features that do not exist: ${unknown.join(', ')}`);
  if (Object.hasOwn(P.top || {}, 'timeline')) die('Use timeline.weeks to set weekly wording. top.timeline would replace the scanned weeks.');
  let changed = 0;
  Object.entries(P.features || {}).forEach(([id, p]) => {
    merge(byId[id], p);
    if ('status' in p || 'evidence' in p) byId[id].checked = today;
    changed++;
  });
  (P.rechecked || []).forEach(id => { byId[id].checked = today; });
  (P.add || []).forEach(f => { if (byId[f.id]) die(`add: feature ${f.id} already exists`); feats.push({ status: 'none', checked: today, ...f }); });
  if ((P.remove || []).length) {
    const gone = new Set(P.remove);
    M.features = feats.filter(f => !gone.has(f.id));
    const keep = ids => (ids || []).filter(id => !gone.has(id));
    (M.people || []).forEach(p => { p.now = keep(p.now); (p.trail || []).forEach(t => { t.features = keep(t.features); }); p.trail = (p.trail || []).filter(t => t.features.length); });
    for (const record of [...(M.timeline?.weeks || []), ...(M.timeline?.moments || [])]) {
      if (Array.isArray(record.features)) record.features = keep(record.features);
    }
    (M.flows || []).forEach(fl => (fl.steps || []).forEach(st => {
      if (Array.isArray(st.features)) st.features = keep(st.features);
      else Object.keys(st.features || {}).forEach(l => { st.features[l] = keep(st.features[l]); });
    }));
  }
  merge(M, P.top || {});
  const T = P.timeline ?? {}, weeks = M.timeline?.weeks || [];
  if (typeof T !== 'object' || Array.isArray(T) || Object.keys(T).some(k => k !== 'weeks')) die('A timeline patch can set only weeks.');
  if ('weeks' in T && (!T.weeks || typeof T.weeks !== 'object' || Array.isArray(T.weeks))) die('timeline.weeks must be an object keyed by Monday.');
  const noWeek = Object.keys(T.weeks || {}).filter(k => !weeks.some(w => w.week === k));
  if (noWeek.length) die(`Patch names weeks the scan has not found: ${noWeek.join(', ')}. A week is named by its Monday, as the scan prints it.`);
  Object.entries(T.weeks || {}).forEach(([k, words]) => {
    if (!words || typeof words !== 'object' || Array.isArray(words) || !Object.keys(words).length) die(`Week ${k} needs an object with title or summary.`);
    const other = Object.keys(words).filter(f => f !== 'title' && f !== 'summary');
    if (other.length) die(`Patch sets ${other.join(', ')} on week ${k}. Only title and summary can be set; the scan fills the rest.`);
    const w = weeks.find(x => x.week === k);
    if (words.title != null && !(typeof words.title === 'string' && words.title.trim())) die(`Week ${k} needs a title in plain text.`);
    if (words.summary != null && !(typeof words.summary === 'string' && words.summary.trim())) die(`Week ${k} needs a summary in plain text.`);
    merge(w, words);
    if (!w.title) delete w.wordsFor;
    else if (words.title || words.summary) w.wordsFor = w.commits;
  });
  save();
  console.log(`Applied: ${changed} feature(s) changed, ${(P.rechecked || []).length} marked rechecked, ${(P.add || []).length} added, ${(P.remove || []).length} removed, top-level fields set: ${Object.keys(P.top || {}).join(', ') || 'none'}${Object.keys(T).length ? `, timeline: ${Object.keys(T.weeks || {}).length} week(s) worded` : ''}.`);
  process.exit(0);
}

// ---------------------------------------------------------------- scan
const readGit = (...args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 256 * 1024 * 1024 });
const git = (...args) => { try { return readGit(...args).replace(/\r?\n$/, ''); } catch { return null; } };
const lines = s => (s || '').split('\n').map(x => x.trim()).filter(Boolean);
const paths = (...args) => (git(...args) || '').split('\0').filter(Boolean);
function readCommits(range) {
  const fields = readGit('log', range, '--root', '--no-merges', '--date=short', '-z', '--name-only', '--format=%x00%an%x00%ae%x00%ad%x00%h%x00%s').split('\0');
  const commits = [];
  for (let i = 0; i < fields.length - 1;) {
    i++;
    const [name, email, date, sha, subject] = fields.slice(i, i + 5);
    i += 5;
    const files = [];
    while (fields[i]) {
      files.push(files.length ? fields[i] : fields[i].replace(/^\n/, ''));
      i++;
    }
    commits.push({ name, email, date, sha, subject, files });
  }
  return commits;
}
const escRx = s => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
const globRx = p => new RegExp('^' + p.split('**').map(part => part.split('*').map(escRx).join('[^/]*')).join('[\\s\\S]*') + '$');
const matches = (patterns, file) => (patterns || []).some(p => p.includes('*') ? globRx(p).test(file) : file === p || file.startsWith(p.endsWith('/') ? p : p + '/'));
const owners = file => feats.filter(f => matches(f.paths, file));
const noise = file => /^system-map\//.test(file) || /(^|\/)(package-lock\.json|pnpm-lock\.yaml|yarn\.lock|[^/]*\.lock)$/.test(file) || /(^|\/)\./.test(file);

const inGit = git('rev-parse', '--is-inside-work-tree') === 'true';
const headRef = inGit && !git('rev-parse', '--verify', 'HEAD') && git('symbolic-ref', '--quiet', 'HEAD');
let unborn = false;
if (headRef) {
  try { readGit('show-ref', '--verify', '--quiet', headRef); }
  catch (err) {
    if (err.status !== 1) die(`Could not read the current branch: ${err.stderr?.trim() || err.message}`);
    unborn = true;
  }
}
let history = [], firstCommit;
if (inGit) {
  try {
    if (readGit('rev-parse', '--is-shallow-repository').trim() !== 'false') die('The checkout is shallow. Fetch the complete history before scanning.');
    if (!unborn) {
      firstCommit = lines(readGit('log', 'HEAD', '--max-parents=0', '--date=short', '--format=%ad')).sort()[0];
      history = readCommits('HEAD');
    }
  } catch (err) {
    die(`Could not read the complete commit history: ${err.stderr?.trim() || err.message}`);
  }
}
const oldDate = M.updated;
const sinceSha = inGit && !unborn ? git('log', '-1', '--format=%H', '--', 'system-map/map.json') : null;
const all = flags.includes('--all') || !sinceSha;

// files that changed since the last committed map, plus what is not committed yet
const committed = sinceSha ? paths('diff', '--name-only', '-z', sinceSha, 'HEAD') : [];
const uncommitted = inGit ? [...new Set([...(unborn ? paths('ls-files', '-z', '--cached') : paths('diff', '--name-only', '-z', 'HEAD')), ...paths('ls-files', '-z', '--others', '--exclude-standard')])] : [];
const changedFiles = [...new Set([...committed, ...uncommitted])].filter(f => !/^system-map\//.test(f));

// people: who committed what, by day
const people = M.people || (M.people = []);
const person = (name, email) => {
  const e = (email || '').replace(/[<>]/g, '').toLowerCase();
  let p = people.find(x => e && (x.emails || []).includes(e)) || people.find(x => x.name === name);
  if (!p) { p = { name, emails: [], now: [], trail: [] }; people.push(p); }
  if (e && !(p.emails || (p.emails = [])).includes(e)) p.emails.push(e);
  p.trail = p.trail || [];
  return p;
};
const bot = (name, email) => /\[bot\]|dependabot|renovate|github-actions/i.test(`${name} ${email}`);
let trailAdded = 0, commitCount = 0;
if (inGit && !unborn) {
  const fullHistory = !sinceSha || !people.some(p => (p.trail || []).length);
  const commits = fullHistory ? history : readCommits(`${sinceSha}..HEAD`);
  commitCount = sinceSha ? +(git('rev-list', '--count', '--no-merges', `${sinceSha}..HEAD`) || 0) : history.length;
  const days = new Map();
  commits.forEach(({ name, email, date, subject, files }) => {
    if (!name || bot(name, email)) return;
    const p = person(name, email), key = `${p.name}\x1f${date}`;
    const d = days.get(key) || { p, date, subjects: [], feats: new Set() };
    d.subjects.push(subject || '');
    files.forEach(f => owners(f).forEach(o => d.feats.add(o.id)));
    days.set(key, d);
  });
  const tidy = s => { let t = s.replace(/^\w+(\([^)]*\))?!?:\s*/, '').trim(); t = t.charAt(0).toUpperCase() + t.slice(1); return /[.!?]$/.test(t) ? t : t + '.'; };
  days.forEach(d => {
    if (!d.feats.size) return;
    const more = d.subjects.length - 1;
    d.p.trail = d.p.trail.filter(t => t.date !== d.date);
    d.p.trail.push({ date: d.date, summary: tidy(d.subjects[0]) + (more ? ` Plus ${more} more commit${more === 1 ? '' : 's'}.` : ''), features: [...d.feats] });
    d.p.trail.sort((a, b) => (a.date < b.date ? -1 : 1));
    trailAdded++;
  });
}

// open branches: which features each one touches, and who is on it
let branchSet = 0, openCount = 0;
people.forEach(p => { p.now = []; });
if (inGit) {
  const current = git('rev-parse', '--abbrev-ref', 'HEAD');
  const defaultB = (git('symbolic-ref', '--short', 'refs/remotes/origin/HEAD') || '').replace(/^origin\//, '') || ['main', 'master'].find(b => git('rev-parse', '--verify', '--quiet', b) !== null) || current;
  const defaultRef = git('rev-parse', '--verify', '--quiet', `origin/${defaultB}`) !== null ? `origin/${defaultB}` : defaultB;
  const open = new Map(), unread = new Set(); // unread: branches past the 40 examined, so nothing is known about them
  lines(git('for-each-ref', '--sort=-committerdate', '--format=%(refname)%1f%(authorname)%1f%(authoremail)', 'refs/heads', 'refs/remotes/origin')).forEach(l => {
    const [ref, name, email] = l.split('\x1f');
    const branch = ref.replace(/^refs\/heads\//, '').replace(/^refs\/remotes\/origin\//, '');
    if (branch === 'HEAD' || branch === defaultB || open.has(branch)) return;
    if (open.size >= 40) { unread.add(branch); return; }
    if (git('merge-base', '--is-ancestor', ref, defaultRef) !== null) return; // already merged
    const touched = new Set();
    paths('diff', '--name-only', '-z', `${defaultRef}...${ref}`).forEach(f => owners(f).forEach(o => touched.add(o.id)));
    open.set(branch, { name, email, touched });
  });
  openCount = open.size;
  feats.forEach(f => {
    const cur = f.work && f.work.branch;
    if (cur && (open.has(cur) || unread.has(cur))) return;
    const pick = [...open.entries()].find(([, b]) => b.touched.has(f.id));
    if (pick) { f.work = { ...(f.work || {}), branch: pick[0] }; branchSet++; }
    else if (cur) { delete f.work.branch; if (!Object.keys(f.work).length) delete f.work; }
  });
  open.forEach(b => { if (!b.touched.size || bot(b.name, b.email)) return; const p = person(b.name, b.email); b.touched.forEach(id => { if (!p.now.includes(id)) p.now.push(id); }); });
  const me = git('config', 'user.name');
  if (me) {
    const p = person(me, git('config', 'user.email'));
    M.runBy = p.name;
    uncommitted.forEach(f => owners(f).forEach(o => { if (!p.now.includes(o.id)) p.now.push(o.id); }));
  }
}

// the timeline: the first commit and one entry per week of code, straight from git. A week is named by its Monday.
// The agent writes each week's words (title, summary) and nothing here touches them. wordsFor is the commit count the
// words were written for, so a week that has grown since comes back on the worklist.
const needWords = [];
if (inGit) {
  const tl = M.timeline || (M.timeline = {}), old = Object.fromEntries((tl.weeks || []).map(w => [w.week, w]));
  if (firstCommit) tl.firstCommit = firstCommit;
  else delete tl.firstCommit;
  const byWeek = new Map();
  history.forEach(({ name, email, date: when, sha, subject, files }) => {
    if (bot(name, email) || !files.some(f => !f.startsWith('system-map/'))) return;
    const date = when > today ? today : when, key = monday(date);
    const w = byWeek.get(key) || { week: key, date, commits: 0, who: new Set(), features: new Set(), subjects: [], shas: [] };
    if (date > w.date) w.date = date;
    w.commits++; w.who.add(person(name, email).name); w.subjects.push(subject || ''); w.shas.push(sha);
    files.forEach(f => owners(f).forEach(o => w.features.add(o.id)));
    byWeek.set(key, w);
  });
  tl.weeks = [...byWeek.values()].sort((a, b) => (a.week < b.week ? -1 : 1)).map(w => {
    const was = old[w.week] || {}, out = { week: w.week, date: w.date, commits: w.commits, who: [...w.who], features: [...w.features] };
    if (was.title) { out.title = was.title; out.wordsFor = was.wordsFor == null ? was.commits : was.wordsFor; }
    if (was.summary) out.summary = was.summary;
    if (!out.title || w.commits > out.wordsFor) needWords.push({ ...out, subjects: w.subjects, shas: w.shas });
    return out;
  });
}

M.updated = today;
save();

// the worklist: the only features the agent needs to read
const changedFeats = feats.filter(f => changedFiles.some(file => matches(f.paths, file)));
const noPaths = feats.filter(f => !(f.paths || []).length);
const work = all ? feats : [...new Set([...changedFeats, ...noPaths])];
const plan = changedFiles.filter(f => matches(M.planPaths, f));
const unowned = changedFiles.filter(f => !noise(f) && !owners(f).length && !plan.includes(f));
const watch = feats.filter(f => f.status === 'progress' || f.blocked);
const cut = (list, n) => list.slice(0, n).join(', ') + (list.length > n ? ` (+${list.length - n} more)` : '');
const out = [];
out.push(`zoom-out scan · ${M.project} · last map ${oldDate} · today ${today}${inGit ? '' : ' · not a git repo, so nothing could be compared'}`);
out.push(`Since the last map: ${commitCount} commit(s), ${changedFiles.length} file(s) changed, ${openCount} open branch(es).`);
out.push(`Filled from git: ${trailAdded} work-trail day(s), "now" for ${people.filter(p => p.now.length).length} person(s), branch set on ${branchSet} feature(s), runBy ${M.runBy || 'unknown'}.`);
out.push('', `WORKLIST: ${work.length} of ${feats.length} feature(s) to recheck${all ? ' (everything: first map, or --all)' : ''}. All others keep their status.`);
work.forEach(f => {
  const files = changedFiles.filter(file => matches(f.paths, file));
  out.push(`  ${f.id} [${f.status}${f.blocked ? ', blocked' : ''}] ${f.title}${(f.paths || []).length ? '' : ' · NO PATHS YET'}${files.length ? ' · changed: ' + cut(files, 4) : ''}`);
});
out.push('', `PLAN DOCUMENTS CHANGED: ${plan.length ? cut(plan, 20) : 'none'}${(M.planPaths || []).length ? '' : ' (no planPaths recorded, so this cannot be told)'}`);
out.push(`CHANGED FILES IN NO FEATURE: ${unowned.length ? cut(unowned, 30) : 'none'}`);
out.push(`IN PROGRESS OR BLOCKED, for the tracker check: ${watch.length ? cut(watch.map(f => f.id), 40) : 'none'}`);
out.push('', `WEEKS OF CODE THAT NEED A SUMMARY: ${needWords.length || 'none'}${needWords.length ? '. Each line is the week, then what was committed in it.' : ''}`);
needWords.forEach(w => {
  // the newest subjects last, and no more than eight, so a busy week stays one readable line
  const subjects = w.subjects.reverse();
  out.push(`  ${w.week} · ${w.commits} commit(s) by ${cut(w.who, 4)}${w.features.length ? ` · features: ${cut(w.features, 8)}` : ''}${w.title ? ` · has grown since its summary "${w.title}"` : ''} · ${subjects.slice(0, 8).join('; ')}${subjects.length > 8 ? ` (+${subjects.length - 8} more)` : ''}`);
  if (subjects.length > 8) out.push(`    git log --no-walk=unsorted --format=%s ${w.shas.reverse().join(' ')}`);
});
console.log(out.join('\n'));
