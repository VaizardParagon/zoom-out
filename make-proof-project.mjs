// Builds a small invented project in git, with three committed versions of its map, so the Timeline has history to read.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
const skill = process.argv[2], root = join(process.cwd(), 'project');
const git = (args, env = {}) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', env: { ...process.env, ...env } });
mkdirSync(root, { recursive: true });
git(['init', '-q', '-b', 'main']); git(['config', 'user.name', 'Maya R']); git(['config', 'user.email', 'maya@example.test']); git(['config', 'commit.gpgsign', 'false']);
const commit = (file, date, subject, who = ['Maya R', 'maya@example.test']) => {
  mkdirSync(dirname(join(root, file)), { recursive: true }); writeFileSync(join(root, file), `${subject} ${date} ${Math.random()}\n`); git(['add', '-A']);
  git(['commit', '-q', '-m', subject, '--author', `${who[0]} <${who[1]}>`], { GIT_AUTHOR_DATE: `${date}T12:00:00`, GIT_COMMITTER_DATE: `${date}T12:00:00` });
};
const sam = ['Sam K', 'sam@example.test'], lena = ['Lena O', 'lena@example.test'];
const map = JSON.parse(readFileSync(join(skill, 'example-map.json'), 'utf8'));
delete map.timeline; map.people = []; map.runBy = undefined;
const setAll = (date, statuses) => { map.updated = date; map.features.forEach(f => { f.status = statuses[f.id] || 'none'; f.checked = date; f.evidence = f.status === 'none' ? undefined : 'Recorded for this example.'; delete f.work; }); };
const saveMap = (date, subject) => { mkdirSync(join(root, 'system-map'), { recursive: true }); writeFileSync(join(root, 'system-map', 'map.json'), JSON.stringify(map, null, 2)); git(['add', '-A']); git(['commit', '-q', '-m', subject], { GIT_AUTHOR_DATE: `${date}T18:00:00`, GIT_COMMITTER_DATE: `${date}T18:00:00` }); };

commit('src/booking/search.ts', '2026-09-18', 'feat: first version of crossing search');
commit('src/notify/confirm.ts', '2026-09-30', 'Send the booking confirmation email', sam);
commit('src/notify/delay.ts', '2026-10-02', 'Text passengers when a sailing is late', lena);
setAll('2026-10-05', { 'search-crossings': 'built', 'confirm-email': 'built', 'delay-text': 'built' });
saveMap('2026-10-05', 'zoom-out: refresh 2026-10-05');
commit('src/booking/vehicle.ts', '2026-10-28', 'Vehicle size check', sam);
commit('tests/booking/vehicle_size.test.ts', '2026-10-29', 'test: vehicle size check', sam);
commit('src/payments/card.ts', '2026-10-30', 'Card payment with test cards');
setAll('2026-11-02', { 'search-crossings': 'tested', 'confirm-email': 'tested', 'delay-text': 'built', 'vehicle-size': 'tested', 'card-payment': 'built' });
saveMap('2026-11-02', 'zoom-out: refresh 2026-11-02');
commit('src/payments/refund.ts', '2026-11-03', 'Refund code', lena);
commit('src/tickets/qr.ts', '2026-11-05', 'QR code on the e-ticket');
commit('apps/ramp/scan.ts', '2026-11-10', 'Scan tickets at the ramp', sam);
commit('src/payments/voucher.ts', '2026-11-11', 'Voucher codes at checkout');
setAll('2026-11-16', { 'search-crossings': 'live', 'confirm-email': 'live', 'delay-text': 'built', 'vehicle-size': 'tested', 'card-payment': 'tested', 'e-ticket': 'tested', refunds: 'built', scan: 'built', vouchers: 'progress' });
saveMap('2026-11-16', 'zoom-out: refresh 2026-11-16');
commit('apps/ramp/offline.ts', '2026-11-24', 'Scan with no signal', sam);
commit('src/payments/voucher.ts', '2026-11-26', 'Voucher codes: reject a used code');
// today's refresh: the scan, then the words and the statuses an agent would write
const run = (...a) => { const r = spawnSync(process.execPath, [join(skill, 'map.mjs'), ...a], { cwd: root, encoding: 'utf8' }); if (r.status) throw new Error(r.stderr); return r.stdout; };
writeFileSync('scan-1.txt', run('scan'));
writeFileSync(join(root, 'patch.json'), JSON.stringify({
  features: { vouchers: { status: 'tested', evidence: 'tests/checkout/voucher.test.ts passes.' }, 'offline-scan': { status: 'progress', evidence: 'Open pull request #215.' }, scan: { status: 'tested', evidence: 'Three scanner tests pass.' } },
  top: { runBy: null },
  timeline: { weeks: {
    '2026-09-14': { title: 'First version of crossing search' }, '2026-09-28': { title: 'Booking confirmation email and the delay text message' },
    '2026-10-26': { title: 'Vehicle size check and card payment with test cards', summary: 'The first passing tests in the project.' },
    '2026-11-02': { title: 'Refund code and the QR code on the e-ticket', summary: 'Refunds are merged and wait for the client\'s rule.' },
    '2026-11-09': { title: 'Ticket scanning at the ramp and voucher codes at checkout' }, '2026-11-23': { title: 'Scanning with no signal, and vouchers refuse a used code' } } },
}));
writeFileSync('apply.txt', run('apply', 'patch.json'));
writeFileSync('scan-2.txt', run('scan'));
const b = spawnSync(process.execPath, [join(skill, 'build.mjs'), root], { encoding: 'utf8' }); writeFileSync('build.txt', b.stdout + b.stderr);
console.log(b.stdout.split('\n').filter(l => /Timeline|Page/.test(l)).join('\n'));
