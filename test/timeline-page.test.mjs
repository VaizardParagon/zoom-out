import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM, VirtualConsole } from 'jsdom';

const skill = fileURLToPath(new URL('../skill/zoom-out/', import.meta.url));

function openTimeline(t, timeline) {
  const root = mkdtempSync(join(tmpdir(), 'zoom-out-page-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const dir = join(root, 'system-map');
  mkdirSync(dir);
  const map = JSON.parse(readFileSync(join(skill, 'example-map.json'), 'utf8'));
  map.timeline = timeline;
  for (const feature of map.features) delete feature.blocked;
  writeFileSync(join(dir, 'map.json'), JSON.stringify(map));
  execFileSync(process.execPath, [join(skill, 'build.mjs'), root]);
  const console = new VirtualConsole();
  console.on('jsdomError', error => {
    if (error.type !== 'css parsing') throw error;
  });
  const dom = new JSDOM(readFileSync(join(dir, 'index.html'), 'utf8'), {
    virtualConsole: console,
    runScripts: 'dangerously',
    url: 'https://project.example/map/',
    beforeParse(window) {
      window.matchMedia = () => ({ matches: false });
      window.scrollTo = () => {};
    },
  });
  t.after(() => dom.window.close());
  const doc = dom.window.document;
  const tabs = doc.querySelectorAll('nav[aria-label="Views"] button');
  assert.equal(tabs[1].getAttribute('aria-label'), 'Timeline');
  tabs[1].click();
  assert.equal(tabs[1].getAttribute('aria-current'), 'page');
  const panel = doc.getElementById('tl');
  assert.equal(panel.closest('[hidden]'), null);
  assert.equal(panel.querySelector('.tl-title').textContent, 'Where the project stands');
  return { doc, panel };
}

const button = (region, text) => {
  const found = [...region.querySelectorAll('button')].find(b => b.textContent.trim() === text);
  assert.ok(found, 'missing button: ' + text);
  return found;
};

test('the first refresh opens on Now with its blocked count and reason for having no finish date', t => {
  const { panel } = openTimeline(t, {});
  assert.match(panel.querySelector('.tl-body').textContent, /\b0 blocked\b/);
  assert.match(panel.textContent, /not enough history to work out a finish date/i);
  const field = panel.querySelector('[aria-label="Moments"]');
  assert.equal(button(field, 'Expand all').disabled, true);
  assert.equal(button(field, 'Collapse all').disabled, true);
});

test('a phase, a meeting and the Now button retain keyboard focus when selected', t => {
  const { doc, panel } = openTimeline(t, {
    firstCommit: '2026-11-01',
    moments: [{ kind: 'meeting', date: '2026-11-03', title: 'Booking review', note: 'Reviewed the checkout.', agreed: ['Add a cabin selector.'] }],
  });
  const field = panel.querySelector('[aria-label="Moments"]');
  assert.match(panel.querySelector('.tl-facts').textContent, /From git only/);
  const phase = field.querySelector('button[aria-expanded="false"]');
  phase.focus();
  phase.click();
  assert.equal(doc.activeElement, phase);
  assert.equal(phase.getAttribute('aria-expanded'), 'true');
  const meeting = [...field.querySelectorAll('button')].find(b => b.textContent.includes('Booking review'));
  meeting.focus();
  meeting.click();
  assert.equal(doc.activeElement, meeting);
  assert.equal(panel.querySelector('.tl-title').textContent, 'Booking review');
  assert.match(panel.querySelector('.tl-body').textContent, /Reviewed the checkout/);
  assert.doesNotMatch(panel.textContent, /\bagreed\b|Add a cabin selector/i);

  const collapse = button(field, 'Collapse all'), expand = button(field, 'Expand all');
  collapse.focus();
  collapse.click();
  assert.equal(doc.activeElement, expand);
  expand.click();
  assert.equal(doc.activeElement, collapse);
  collapse.click();
  const bar = panel.querySelector('.tl-rail button[aria-label*="Booking review"]');
  bar.focus();
  bar.click();
  assert.equal(doc.activeElement, bar);
  assert.equal(bar.getAttribute('aria-pressed'), 'true');
  assert.equal(phase.getAttribute('aria-expanded'), 'true');

  const now = button(panel.querySelector('.tl-nav'), 'Now');
  now.focus();
  now.click();
  assert.equal(doc.activeElement, button(panel.querySelector('.tl-nav'), 'Now'));
  assert.equal(panel.querySelector('.tl-title').textContent, 'Where the project stands');
  doc.activeElement.dispatchEvent(new doc.defaultView.KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
  assert.equal(panel.querySelector('.tl-title').textContent, 'Booking review');
  assert.equal(doc.activeElement, button(panel.querySelector('.tl-nav'), 'Now'));
});
