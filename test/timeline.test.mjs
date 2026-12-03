// Checks the Timeline: what timeline.mjs works out, what the build puts in the page, and what the scan reads from git.
// Run: node --test "test/*.test.mjs"
// Dates are checked against the 2026 calendar, where 19 October and 9 November are Mondays.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, renameSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const skill = join(dirname(fileURLToPath(import.meta.url)), '..', 'skill', 'zoom-out');
import { buildTimeline, pacedFinish, checkTimeline, monday } from '../skill/zoom-out/timeline.mjs';
const example = JSON.parse(readFileSync(join(skill, 'example-map.json'), 'utf8'));

const tally = (date, total, counts) => ({ date, total, blocked: 0, counts: { none: 0, progress: 0, built: 0, tested: 0, live: 0, ...counts } });
// A small map: three features, one week of code, and whatever timeline the test gives it.
const small = (timeline, over = {}) => structuredClone({
  ...example, updated: '2026-11-12', matrices: undefined,
  features: example.features.slice(0, 3), flows: [], people: [], runBy: undefined, parts: example.parts.filter(p => p.id === 'search' || p.external),
  links: [], timeline, ...over,
});

function temporaryRoot(prefix) {
  const root = mkdtempSync(join(tmpdir(), prefix));
  after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}

function build(map, template) {
  const root = temporaryRoot('zoom-out-timeline-');
  mkdirSync(join(root, 'system-map'));
  writeFileSync(join(root, 'system-map', 'map.json'), JSON.stringify(map, null, 2));
  if (template) writeFileSync(join(root, 'system-map', 'template.html'), template);
  const run = spawnSync(process.execPath, [join(skill, 'build.mjs'), root], { encoding: 'utf8' });
  const html = existsSync(join(root, 'system-map', 'index.html')) ? readFileSync(join(root, 'system-map', 'index.html'), 'utf8') : null;
  // The map the page was given, read back out of the page.
  const data = html ? JSON.parse(/<script id="map-data" type="application\/json">([\s\S]*?)<\/script>/.exec(html)[1]) : null;
  const artifact = html && readFileSync(join(root, 'system-map', 'index.artifact.html'), 'utf8');
  return { ...run, html, artifact, data };
}

test('a week of code is named by its Monday', () => {
  assert.equal(new Date('2026-11-09T00:00:00Z').getUTCDay(), 1, 'the calendar: 9 Nov 2026 is a Monday');
  assert.equal(monday('2026-11-09'), '2026-11-09');
  assert.equal(monday('2026-11-11'), '2026-11-09');
  assert.equal(monday('2026-11-15'), '2026-11-09', 'Sunday belongs to the week that started on Monday');
  assert.equal(monday('2026-11-01'), '2026-10-26', 'a week can start in the month before');
});

test('the finish is worked out from the pace of features reaching testing', () => {
  // 2 of 12 done on 1 Nov, 6 of 12 on 15 Nov: 4 in 14 days, so 2 a week. 6 are left, which is 21 days more.
  const f = pacedFinish([tally('2026-11-01', 12, { tested: 2, none: 10 }), tally('2026-11-15', 12, { tested: 4, live: 2, none: 6 })], '2026-11-15');
  assert.equal(f.date, '2026-12-06');
  assert.match(f.basis, /2 on 1 Nov 2026 and 6 on 15 Nov 2026/);
  assert.match(f.basis, /remaining 6 features would take about 21 days/);
});

test('with fewer than two refreshes there is no finish date, and the reason is given', () => {
  const f = pacedFinish([tally('2026-11-12', 12, { tested: 3, none: 9 })], '2026-11-12');
  assert.equal(f.date, null);
  assert.match(f.basis, /not enough history/i);
  const t = buildTimeline(small({ firstCommit: '2026-09-18' }), [tally('2026-11-12', 3, { tested: 1, none: 2 })]);
  assert.equal(t.finish.date, null);
  assert.ok(!t.moments.some(m => m.kind === 'finish'), 'no Finish moment is shown without a date');
});

test('a flat or falling tested count gives no finish date', () => {
  for (const count of [4, 3]) {
    const f = pacedFinish([tally('2026-11-01', 12, { tested: 4, none: 8 }), tally('2026-11-15', 12, { tested: count, none: 12 - count })], '2026-11-20');
    assert.equal(f.date, null);
    assert.ok(f.basis.includes(`4 on 1 Nov 2026 and ${count} on 15 Nov 2026`), f.basis);
    assert.match(f.basis, /no net increase/);
  }
});

test('when every feature works in testing the finish is the day that was seen', () => {
  const f = pacedFinish([tally('2026-11-01', 4, { tested: 2, none: 2 }), tally('2026-11-15', 4, { tested: 3, live: 1 })], '2026-11-20');
  assert.equal(f.date, '2026-11-15');
});

test('later refreshes keep the first finish date of the uninterrupted complete run', () => {
  const map = small({ firstCommit: '2026-11-01' }, { updated: '2026-11-20' });
  map.features.forEach(f => { f.status = 'tested'; });
  const observations = [
    tally('2026-11-01', 3, { tested: 3 }),
    tally('2026-11-15', 3, { tested: 2, built: 1 }),
    tally('2026-11-15', 3, { tested: 2, live: 1 }),
    tally('2026-11-18', 3, { tested: 3 }),
  ];
  const timeline = buildTimeline(map, observations);
  assert.equal(timeline.finish.date, '2026-11-15');
  const finish = timeline.moments.find(m => m.kind === 'finish');
  assert.equal(finish.date, '2026-11-15');
  assert.ok(finish.i < timeline.nowI);
  assert.equal(timeline.nodes.find(n => n.key === 'finish').state, 'past');
  assert.equal(buildTimeline(map, observations.slice(0, 2)).finish.date, '2026-11-20');
});

test('merged refreshes date firsts, Finishing and completion by refresh date', () => {
  const map = small({ firstCommit: '2026-11-01' });
  map.features.forEach(f => { f.status = 'live'; });
  const timeline = buildTimeline(map, [
    tally('2026-11-01', 3, { none: 3 }),
    tally('2026-11-10', 3, { live: 3 }),
    tally('2026-11-02', 3, { live: 3 }),
  ]);
  assert.deepEqual(timeline.moments.filter(m => m.kind === 'milestone').map(m => m.date),
    ['2026-11-01', '2026-11-02', '2026-11-02']);
  assert.equal(timeline.phases[timeline.nowPh].from, '2026-11-02');
  assert.equal(timeline.finish.date, '2026-11-02');
});

test('a map with no timeline has no Timeline', () => {
  assert.equal(buildTimeline(small(undefined), []), null);
});

test('moments run in order from the first commit, through now, to what is expected and the finish', () => {
  const t = buildTimeline(small({
    firstCommit: '2026-09-18',
    weeks: [
      { week: '2026-11-09', date: '2026-11-11', commits: 4, title: 'Vouchers at checkout' },
      { week: '2026-09-14', date: '2026-09-18', commits: 2, title: 'First version of search' },
    ],
    moments: [
      { date: '2026-12-01', kind: 'expected', title: 'Vouchers merged', basis: 'An open pull request.' },
      { date: '2026-11-01', kind: 'expected', title: 'Overdue assumption', basis: 'An open pull request.' },
      { date: '2026-09-19', kind: 'milestone', title: 'First commit' },
    ],
  }, { hasLive: false }), [tally('2026-11-01', 3, { tested: 1, none: 2 }), tally('2026-11-12', 3, { tested: 2, none: 1 })]);
  assert.deepEqual(t.moments.map(m => m.kind), ['milestone', 'week', 'week', 'now', 'phase', 'finish', 'expected']);
  assert.deepEqual(t.moments.map(m => m.title).slice(0, 3), ['First commit', 'First version of search', 'Vouchers at checkout']);
  assert.equal(t.moments[t.nowI].kind, 'now');
  assert.equal(t.moments[t.nowI].date, '2026-11-12', 'now is the date of the map');
  assert.equal(t.start, '2026-09-18');
  // 1 of 3 done on 1 Nov and 2 of 3 on 12 Nov: 1 in 11 days, so the last one needs 11 days more.
  assert.equal(t.finish.date, '2026-11-23');
});

test('a first is a milestone only when two maps saw it happen between them', () => {
  const tl = { firstCommit: '2026-09-18' };
  const seen = buildTimeline(small(tl), [tally('2026-10-01', 3, { none: 3 }), tally('2026-10-20', 3, { tested: 1, none: 2 }), tally('2026-11-12', 3, { tested: 1, live: 1, none: 1 })]);
  assert.deepEqual(seen.moments.filter(m => m.kind === 'milestone').map(m => [m.date, m.title]),
    [['2026-09-18', 'First commit'], ['2026-10-20', 'First feature works in testing'], ['2026-11-12', 'First feature proven live']]);
  // The first map already had a tested feature, so nobody can say when that first happened.
  const late = buildTimeline(small(tl, { hasLive: false }), [tally('2026-10-20', 3, { tested: 1, none: 2 }), tally('2026-11-12', 3, { tested: 2, none: 1 })]);
  assert.deepEqual(late.moments.filter(m => m.kind === 'milestone').map(m => m.title), ['First commit']);
});

test('without meetings the phases are Building, then Finishing once every feature is at least built', () => {
  const tl = { firstCommit: '2026-09-18' };
  const building = buildTimeline(small(tl), [tally('2026-11-12', 3, { tested: 1, none: 2 })]);
  assert.deepEqual(building.phases.map(p => [p.title, p.from, p.state]), [['Building', '2026-09-18', 'now']]);
  const waiting = building.moments.find(m => m.kind === 'phase');
  assert.equal(waiting.title, 'Finishing', 'Finishing is shown as still to come');
  assert.equal(waiting.date, undefined);
  assert.equal(waiting.when, 'Not started');
  assert.ok(building.nowI < waiting.i, 'and it sits after now');

  const allBuilt = small(tl, { features: example.features.slice(0, 3).map(f => ({ ...f, status: 'built', evidence: 'Merged.' })) });
  const finishing = buildTimeline(allBuilt, [tally('2026-10-01', 3, { built: 1, none: 2 }), tally('2026-11-02', 3, { built: 3 }), tally('2026-11-12', 3, { built: 3 })]);
  assert.deepEqual(finishing.phases.map(p => [p.title, p.from, p.state]), [['Building', '2026-09-18', 'past'], ['Finishing', '2026-11-02', 'now']]);
  assert.ok(!finishing.moments.some(m => m.kind === 'phase'), 'no waiting step once Finishing has started');
});

test('Finishing begins on the first day when every feature is already built', () => {
  const map = small({ firstCommit: '2026-11-12' });
  map.features.forEach(f => { f.status = 'built'; });
  const t = buildTimeline(map);
  assert.deepEqual(t.phases.map(p => [p.title, p.from, p.state]), [
    ['Building', '2026-11-12', 'past'], ['Finishing', '2026-11-12', 'now'],
  ]);
  assert.equal(t.phases[t.moments[t.nowI].ph].title, 'Finishing');
});

test('the stepper gets one step per phase that holds several moments, and one per moment that stands alone', () => {
  const t = buildTimeline(small({
    firstCommit: '2026-09-18',
    weeks: [{ week: '2026-09-14', date: '2026-09-18', commits: 2, title: 'First version of search' }, { week: '2026-11-09', date: '2026-11-11', commits: 4 }],
    moments: [{ date: '2026-11-19', kind: 'expected', title: 'Vouchers merged', basis: 'An open pull request.' }],
  }), []);
  const [phase, now, waiting, next] = t.nodes;
  assert.equal(t.nodes.length, 4);
  assert.equal(phase.title, 'Building');
  assert.equal(phase.state, 'past');
  assert.deepEqual(phase.items.map(m => m.title), ['First commit', 'First version of search', '4 commits'], 'a week with no summary shows its commit count');
  assert.match(phase.desc, /18 Sep to 11 Nov · 1 milestone · 2 weeks of code/);
  assert.equal(now.state, 'now');
  assert.equal(now.single.i, t.nowI);
  assert.equal(next.single.title, 'Vouchers merged', 'a moment alone is its own step');
  assert.equal(next.state, 'future');
  assert.equal(waiting.title, 'Finishing');
  // every moment is in exactly one step
  const inSteps = t.nodes.flatMap(n => (n.single ? [n.single.i] : n.items.map(m => m.i))).sort((a, b) => a - b);
  assert.deepEqual(inSteps, t.moments.map(m => m.i));
});

test('a broken timeline is named in plain words', () => {
  const errs = checkTimeline(small({
    firstCommit: 'last week',
    weeks: [{ week: '2026-11-11', date: '2026-11-11', commits: 3 }, { week: '2026-11-02', date: '2026-11-20', commits: 0, features: ['no-such-feature'] }],
    moments: [{ date: '2026-11-19', kind: 'expected', title: 'Vouchers merged' }, { date: '2026-11-19', kind: 'party', title: 'Launch party' }],
  }));
  const has = rx => assert.ok(errs.some(e => rx.test(e)), `expected a problem matching ${rx} in:\n${errs.join('\n')}`);
  has(/firstCommit: must be a date/);
  has(/weeks 1 \(2026-11-11\): week must be the date of a Monday/);
  has(/weeks 2 \(2026-11-02\): date must be a day in that week/);
  has(/weeks 2 \(2026-11-02\): commits must be a count of 1 or more/);
  has(/feature "no-such-feature" does not exist/);
  has(/Vouchers merged\): an expected moment needs basis/);
  has(/Launch party\): kind must be meeting, milestone or expected/);
  assert.deepEqual(checkTimeline(example), [], 'the example map is fine');
});

test('the build refuses a map with a broken timeline and says what is wrong', () => {
  const r = build(small({ weeks: [{ week: '2026-11-11', date: '2026-11-11', commits: 3 }] }));
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /week must be the date of a Monday/);
});

test('both page files without a Timeline match the template with its Timeline blocks removed', () => {
  const original = readFileSync(join(skill, 'template.html'), 'utf8');
  const baseline = original.replace(/^[ \t]*\/\*<timeline>\*\/\r?\n[\s\S]*?^[ \t]*\/\*<\/timeline>\*\/\r?\n/gm, '');
  const map = { ...example, timeline: undefined };
  const without = build(map), expected = build(map, baseline);
  assert.equal(without.status, 0, without.stderr);
  assert.equal(expected.status, 0, expected.stderr);
  assert.equal(without.html, expected.html);
  assert.equal(without.artifact, expected.artifact);
  assert.equal(without.data._timeline, undefined);
});

test('Timeline validation rejects impossible calendar dates and malformed moment and week fields', () => {
  const moment = { kind: 'meeting', title: 'Review', date: '2026-02-30', features: 'vouchers', note: [], source: 1, basis: {} };
  const map = small({
    firstCommit: '2026-02-30',
    weeks: [{ week: '2026-03-02', date: '2026-02-30', commits: 1, wordsFor: -2, features: 'vouchers' }],
    moments: [moment],
  }, { updated: '2026-02-30' });
  const r = build(map);
  assert.notEqual(r.status, 0);
  for (const message of ['updated:', 'firstCommit:', 'date must be a day', 'wordsFor', 'date must be a date', 'note must be text', 'source must be text', 'basis must be text']) assert.ok(r.stderr.includes(message), r.stderr);
  assert.equal(r.stderr.split('features must be a list').length - 1, 2);
});

test('committed transitions survive later refreshes and the chart keeps its own history', () => {
  const r = repo(), map = r.read(), dir = join(r.root, 'system-map');
  map.timeline = { firstCommit: '2026-09-01' };
  map.features.forEach(f => { f.status = 'none'; });
  let version = 0;
  const record = date => {
    map.updated = date;
    map.recap = 'Refresh ' + ++version;
    writeFileSync(join(dir, 'map.json'), JSON.stringify(map));
    r.commit('refresh', date, map.recap);
  };
  record('2026-09-01');
  map.features.forEach(f => { f.status = 'tested'; f.evidence = 'The feature passed its test.'; });
  record('2026-09-01');
  map.features[0].status = 'none';
  for (let i = 1; i <= 63; i++) record(new Date(Date.UTC(2026, 8, 1 + i)).toISOString().slice(0, 10));
  map.updated = '2026-11-12';
  map.features[1].status = 'live';
  writeFileSync(join(dir, 'map.json'), JSON.stringify(map));
  execFileSync(process.execPath, [join(skill, 'build.mjs'), r.root]);
  const html = readFileSync(join(dir, 'index.html'), 'utf8');
  const { _timeline: tl, _history } = JSON.parse(/<script id="map-data" type="application\/json">([\s\S]*?)<\/script>/.exec(html)[1]);
  assert.equal(_history.length, 61);
  assert.deepEqual(tl.moments.filter(m => m.kind === 'milestone').map(m => [m.title, m.date]), [
    ['First commit', '2026-09-01'], ['First feature works in testing', '2026-09-01'], ['First feature proven live', '2026-11-12'],
  ]);
  assert.equal(tl.phases[tl.nowPh].from, '2026-09-01');
});

test('a project\'s own copy of the template from before the Timeline is reported as out of date', () => {
  const root = temporaryRoot('zoom-out-timeline-');
  mkdirSync(join(root, 'system-map'));
  writeFileSync(join(root, 'system-map', 'map.json'), JSON.stringify(example));
  const old = readFileSync(join(skill, 'template.html'), 'utf8').replace(/^[ \t]*\/\*<timeline>\*\/\r?\n[\s\S]*?^[ \t]*\/\*<\/timeline>\*\/\r?\n/gm, '');
  writeFileSync(join(root, 'system-map', 'template.html'), old);
  const run = spawnSync(process.execPath, [join(skill, 'build.mjs'), root], { encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /TEMPLATE OUT OF DATE: system-map\/template\.html has no Timeline/);
});

// ---------------------------------------------------------------- the scan, against a real git repository
function repo() {
  const root = temporaryRoot('zoom-out-scan-');
  const git = (args, env = {}) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', env: { ...process.env, ...env } });
  git(['init', '-q', '-b', 'main']);
  git(['config', 'user.name', 'Maya R']); git(['config', 'user.email', 'maya@example.test']); git(['config', 'commit.gpgsign', 'false']);
  const commit = (file, date, subject, who = ['Maya R', 'maya@example.test']) => {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), `${subject}\n${date}\n${Math.random()}\n`);
    git(['add', '-A']);
    const when = `${date}T12:00:00`;
    git(['commit', '-q', '-m', subject, '--author', `${who[0]} <${who[1]}>`], { GIT_AUTHOR_DATE: when, GIT_COMMITTER_DATE: when });
  };
  const map = small(undefined);
  delete map.timeline;
  mkdirSync(join(root, 'system-map'));
  writeFileSync(join(root, 'system-map', 'map.json'), JSON.stringify(map, null, 2));
  const mapmjs = (...args) => spawnSync(process.execPath, [join(skill, 'map.mjs'), ...args], { cwd: root, encoding: 'utf8' });
  const read = () => JSON.parse(readFileSync(join(root, 'system-map', 'map.json'), 'utf8'));
  const patch = p => { writeFileSync(join(root, 'patch.json'), JSON.stringify(p)); return mapmjs('apply', 'patch.json'); };
  return { root, git, commit, mapmjs, read, patch };
}

test('future author dates keep the same week and wording on a rescan', () => {
  const r = repo();
  const monday = new Date();
  monday.setUTCDate(monday.getUTCDate() + 15 - monday.getUTCDay());
  const week = monday.toISOString().slice(0, 10);
  const tuesday = new Date(monday);
  tuesday.setUTCDate(tuesday.getUTCDate() + 1);
  const date = tuesday.toISOString().slice(0, 10);
  r.commit('code', date, 'Add passenger lookup');
  const scan = r.mapmjs('scan');
  assert.equal(scan.status, 0, scan.stderr);
  const map = r.read();
  assert.ok(map.updated < week);
  assert.equal(map.timeline.firstCommit, date);
  assert.deepEqual(map.timeline.weeks.map(w => [w.week, w.date]), [[week, date]]);
  const patch = r.patch({ timeline: { weeks: { [week]: { title: 'Passenger lookup' } } } });
  assert.equal(patch.status, 0, patch.stderr);
  const again = r.mapmjs('scan');
  assert.equal(again.status, 0, again.stderr);
  assert.match(again.stdout, /WEEKS OF CODE THAT NEED A SUMMARY: none/);
  assert.deepEqual(r.read().timeline.weeks.map(w => [w.week, w.date, w.title]), [[week, date, 'Passenger lookup']]);
});

test('the scan finds the first commit and one week of code per week, with who and which features', () => {
  const r = repo();
  r.commit('system-map/history.json', '2026-10-26', 'Initial map', ['build[bot]', 'bot@example.test']);
  r.commit('src/booking/search.ts', '2026-10-20', 'feat: search crossings');           // week of Mon 19 Oct
  r.commit('src/booking/vehicle.ts', '2026-10-23', 'Vehicle size check', ['Sam K', 'sam@example.test']);
  r.commit('README.md', '2026-11-11', 'Explain the booking flow');                       // week of Mon 9 Nov, no feature
  const run = r.mapmjs('scan');
  assert.equal(run.status, 0, run.stderr);
  const tl = r.read().timeline;
  assert.equal(tl.firstCommit, '2026-10-26', 'the root may be a map-only bot commit with a backdated descendant');
  assert.deepEqual(tl.weeks.map(w => [w.week, w.date, w.commits]), [['2026-10-19', '2026-10-23', 2], ['2026-11-09', '2026-11-11', 1]]);
  assert.deepEqual(tl.weeks[0].who.sort(), ['Maya R', 'Sam K']);
  assert.deepEqual(tl.weeks[0].features.sort(), ['search-crossings', 'vehicle-size']);
  assert.deepEqual(tl.weeks[1].features, [], 'a week of commits outside every feature still counts as a week of code');
  // both weeks have no words yet, so both are on the worklist with what was committed
  assert.match(run.stdout, /WEEKS OF CODE THAT NEED A SUMMARY: 2/);
  assert.match(run.stdout, /2026-10-19 · 2 commit\(s\) by .*search crossings/);
});

test('a commit that only saves the map is a refresh, not a week of code', () => {
  const r = repo();
  r.commit('src/booking/search.ts', '2026-10-20', 'feat: search crossings');
  r.commit('system-map/history.json', '2026-11-11', 'zoom-out: refresh 2026-11-11');   // week of Mon 9 Nov, the map only
  r.commit('system-map/index.html', '2026-10-22', 'zoom-out: refresh 2026-10-22');      // same week as the code
  r.mapmjs('scan');
  assert.deepEqual(r.read().timeline.weeks.map(w => [w.week, w.commits]), [['2026-10-19', 1]]);
});

test('a week keeps its words, and comes back on the worklist only when it has grown', () => {
  const r = repo();
  r.commit('src/booking/search.ts', '2026-10-20', 'feat: search crossings');
  r.commit('src/booking/vehicle.ts', '2026-11-10', 'Vehicle size check');
  r.mapmjs('scan');
  const applied = r.patch({ timeline: { weeks: { '2026-10-19': { title: 'First version of crossing search' }, '2026-11-09': { title: 'Vehicle size check', summary: 'With its tests.' } } } });
  assert.equal(applied.status, 0, applied.stderr);

  const again = r.mapmjs('scan');
  assert.match(again.stdout, /WEEKS OF CODE THAT NEED A SUMMARY: none/);
  assert.deepEqual(r.read().timeline.weeks.map(w => [w.title, w.summary]), [['First version of crossing search', undefined], ['Vehicle size check', 'With its tests.']]);

  r.commit('src/booking/vehicle.ts', '2026-11-12', 'Refuse a vehicle that is too long');
  const grown = r.mapmjs('scan');
  assert.match(grown.stdout, /WEEKS OF CODE THAT NEED A SUMMARY: 1/);
  assert.match(grown.stdout, /2026-11-09 · 2 commit\(s\).*has grown since its summary "Vehicle size check".*Refuse a vehicle that is too long/);
  assert.ok(!/\n {2}2026-10-19 /.test(grown.stdout), 'the week that did not change is left alone');
  assert.equal(r.read().timeline.weeks[1].title, 'Vehicle size check', 'the old words stay until new ones are written');
});

test('a patch can word a week the scan found, and nothing else about it', () => {
  const r = repo();
  r.commit('src/booking/search.ts', '2026-10-20', 'feat: search crossings');
  r.mapmjs('scan');
  const unknown = r.patch({ timeline: { weeks: { '2026-10-26': { title: 'A week with no commits' } } } });
  assert.notEqual(unknown.status, 0);
  assert.match(unknown.stderr, /weeks the scan has not found: 2026-10-26/);
  const counts = r.patch({ timeline: { weeks: { '2026-10-19': { commits: 99 } } } });
  assert.notEqual(counts.status, 0);
  assert.match(counts.stderr, /Only title and summary can be set/);
  assert.equal(r.read().timeline.weeks[0].commits, 1, 'a refused patch changes nothing');
  const before = r.read();
  for (const patch of [{ top: { timeline: null } }, { top: { timeline: { weeks: [] } } }, ...['moments', 'phases', 'finish'].map(k => ({ timeline: { [k]: [] } }))]) {
    assert.notEqual(r.patch(patch).status, 0);
    assert.deepEqual(r.read(), before);
  }
});

test('a scanned and worded repository builds a page whose Timeline holds its weeks', () => {
  const r = repo();
  r.commit('src/booking/search.ts', '2026-10-20', 'feat: search crossings');
  r.mapmjs('scan');
  r.patch({ timeline: { weeks: { '2026-10-19': { title: 'First version of crossing search' } } }, top: { recap: 'Search is in.', nextSteps: [{ step: 'Test search.', why: 'It is built and unproven.' }] } });
  const run = spawnSync(process.execPath, [join(skill, 'build.mjs'), r.root], { encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  const html = readFileSync(join(r.root, 'system-map', 'index.html'), 'utf8');
  const data = JSON.parse(/<script id="map-data" type="application\/json">([\s\S]*?)<\/script>/.exec(html)[1]);
  const week = data._timeline.moments.find(m => m.kind === 'week');
  assert.equal(week.title, 'First version of crossing search');
  assert.equal(week.when, 'Week of 19 Oct 2026');
  assert.deepEqual(data._timeline.moments.map(m => m.kind).slice(0, 2), ['milestone', 'week'], 'the first commit comes before the week it is in');
});


test('a shrinking week keeps its wording and stays off the worklist', () => {
  const r = repo();
  r.commit('work', '2026-10-20', 'First change');
  r.commit('work', '2026-10-21', 'Second change');
  r.mapmjs('scan');
  r.patch({ timeline: { weeks: { '2026-10-19': { title: 'Passenger search' } } } });
  r.git(['reset', '--soft', 'HEAD^']);
  const scan = r.mapmjs('scan');
  assert.equal(scan.status, 0, scan.stderr);
  assert.match(scan.stdout, /WEEKS OF CODE THAT NEED A SUMMARY: none/);
  const [week] = r.read().timeline.weeks;
  assert.deepEqual([week.commits, week.wordsFor, week.title], [1, 2, 'Passenger search']);
});

test('the scan command retrieves every subject of an overflowing week', () => {
  const r = repo(), subjects = Array.from({ length: 9 }, (_, i) => `Booking change ${i + 1}`);
  for (const subject of subjects) r.commit('work', '2026-10-20', subject);
  r.commit('system-map/digest', '2026-10-20', 'Map refresh');
  r.commit('work', '2026-10-20', 'Automated update', ['build[bot]', 'bot@example.test']);
  const scan = r.mapmjs('scan');
  assert.equal(scan.status, 0, scan.stderr);
  const preview = scan.stdout.split('\n').find(line => line.startsWith('  2026-10-19'));
  assert.match(preview, /Booking change 8 \(\+1 more\)/);
  assert.doesNotMatch(preview, /Booking change 9/);
  const cmd = scan.stdout.split('\n').map(line => line.trim()).find(line => line.startsWith('git log '));
  assert.deepEqual(r.git(cmd.split(/\s+/).slice(1)).trimEnd().split('\n'), subjects);
});

test('the first scan on an unborn branch reports no commits or weeks', () => {
  const r = repo();
  const scan = r.mapmjs('scan');
  assert.equal(scan.status, 0, scan.stderr);
  assert.deepEqual(r.read().timeline, { weeks: [] });
  assert.match(scan.stdout, /Since the last map: 0 commit/);
  assert.match(scan.stdout, /WEEKS OF CODE THAT NEED A SUMMARY: none/);
});

test('a failed commit history read preserves the saved map', () => {
  const r = repo();
  r.commit('work', '2026-10-20', 'Find passengers');
  r.mapmjs('scan');
  const path = join(r.root, 'system-map', 'map.json'), before = readFileSync(path, 'utf8');
  const tree = r.git(['rev-parse', 'HEAD^{tree}']).trim();
  rmSync(join(r.root, '.git', 'objects', tree.slice(0, 2), tree.slice(2)));
  const scan = r.mapmjs('scan');
  assert.notEqual(scan.status, 0);
  assert.match(scan.stderr, /history/);
  assert.equal(readFileSync(path, 'utf8'), before);
});

test('a shallow history read preserves the saved map', () => {
  const r = repo();
  r.commit('work', '2026-10-20', 'Find passengers');
  r.mapmjs('scan');
  r.patch({ timeline: { weeks: { '2026-10-19': { title: 'Passenger search' } } } });
  r.commit('system-map/digest', '2026-10-28', 'Save the worded map');
  const shallow = temporaryRoot('zoom-out-shallow-');
  r.git(['clone', '-q', '--no-local', '--depth=1', r.root, shallow]);
  const file = join(shallow, 'system-map', 'map.json'), before = readFileSync(file, 'utf8');
  const scan = spawnSync(process.execPath, [join(skill, 'map.mjs'), 'scan'], { cwd: shallow, encoding: 'utf8' });
  assert.notEqual(scan.status, 0);
  assert.match(scan.stderr, /shallow/);
  assert.equal(readFileSync(file, 'utf8'), before);
});

test('removing a feature cleans references in weeks and supplied moments', () => {
  const r = repo();
  r.commit('src/booking/search.ts', '2026-10-20', 'Find passengers');
  r.mapmjs('scan');
  const map = r.read();
  map.timeline.moments = [{ kind: 'meeting', date: '2026-10-20', title: 'Search review', features: ['search-crossings', 'vehicle-size'] }];
  writeFileSync(join(r.root, 'system-map', 'map.json'), JSON.stringify(map));
  const patch = r.patch({ remove: ['search-crossings'], timeline: { weeks: { '2026-10-19': { title: 'Passenger search' } } } });
  assert.equal(patch.status, 0, patch.stderr);
  const { weeks, moments } = r.read().timeline;
  assert.deepEqual(weeks[0].features, []);
  assert.deepEqual(moments[0].features, ['vehicle-size']);
});

test('empty commits supply the root milestone but do not create or grow weekly summaries', () => {
  const r = repo();
  const empty = date => r.git(['commit', '--allow-empty', '-m', 'No code changed'], {
    GIT_AUTHOR_DATE: date + 'T12:00:00Z', GIT_COMMITTER_DATE: date + 'T12:00:00Z',
  });
  empty('2026-10-15');
  r.commit('code', '2026-10-19', 'Add passenger lookup');
  empty('2026-10-22');
  const scan = r.mapmjs('scan');
  assert.equal(scan.status, 0, scan.stderr);
  const tl = r.read().timeline;
  assert.equal(tl.firstCommit, '2026-10-15');
  assert.deepEqual(tl.weeks.map(w => [w.week, w.commits]), [['2026-10-19', 1]]);
});

test('a grown week needs supplied wording before the patch acknowledges its new commits', () => {
  const r = repo(), monday = '2026-10-19';
  const apply = words => r.patch({ timeline: { weeks: { [monday]: words } } });
  r.commit('work', monday, 'Add booking');
  r.mapmjs('scan');
  assert.equal(apply({ title: 'Booking', summary: 'The form opens.' }).status, 0);
  r.commit('work', '2026-10-20', 'Save booking');
  r.mapmjs('scan');
  for (const words of [{}, { title: ' ' }, { summary: '' }]) {
    assert.notEqual(apply(words).status, 0);
    assert.equal(r.read().timeline.weeks[0].wordsFor, 1);
  }
  assert.equal(apply({ summary: null }).status, 0);
  assert.equal(r.read().timeline.weeks[0].wordsFor, 1);
  assert.match(r.mapmjs('scan').stdout, /WEEKS OF CODE THAT NEED A SUMMARY: 1/);
  assert.equal(apply({ summary: 'Passengers can save the form.' }).status, 0);
  assert.match(r.mapmjs('scan').stdout, /WEEKS OF CODE THAT NEED A SUMMARY: none/);
});

test('git paths retain their spelling across weeks, trails, branch owners and the worklist', () => {
  const r = repo(), map = r.read();
  const special = process.platform === 'win32' ? ' é' : '\n é\x1e';
  const tracked = special + 'ordered.ts', dirty = special + 'dirty.ts';
  const untracked = special + 'untracked.ts', branchFile = special + 'branch.ts';
  const [first, second, third] = map.features;
  first.paths = [tracked];
  second.paths = [dirty, untracked];
  third.paths = [branchFile];
  writeFileSync(join(r.root, 'system-map', 'map.json'), JSON.stringify(map));
  r.commit(dirty, '2026-10-12', 'Begin implementation');
  r.git(['switch', '-q', '-c', 'booking']);
  r.commit(branchFile, '2026-10-13', 'Branch work');
  r.git(['switch', '-q', 'main']);
  r.commit(tracked, '2026-10-20', 'Booking changes');
  writeFileSync(join(r.root, dirty), 'Local edit');
  writeFileSync(join(r.root, untracked), 'Untracked edit');
  const scan = r.mapmjs('scan');
  assert.equal(scan.status, 0, scan.stderr);
  const saved = r.read(), author = saved.people.find(p => p.name === 'Maya R');
  assert.deepEqual(saved.timeline.weeks.map(w => w.features), [[second.id], [first.id]]);
  assert.deepEqual(author.trail.map(t => t.features), [[second.id], [first.id]]);
  assert.deepEqual(author.now.sort(), [second.id, third.id].sort());
  assert.equal(saved.features[2].work.branch, 'booking');
  assert.ok(scan.stdout.includes(dirty));
  assert.ok(scan.stdout.includes(untracked));
  assert.match(scan.stdout, /WORKLIST: 2 of 3/);
});
