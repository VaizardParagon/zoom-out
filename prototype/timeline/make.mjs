#!/usr/bin/env node
// PROTOTYPE, throwaway. Not part of the skill and never installed.
// Question: what should the Timeline view of the system map look like?
// Plan: variants of one Timeline view, on a new "Timeline" tab in the real page's dock, switched
// with ?variant=G|H|B|D and the yellow bar at the top. ?meetings=off shows the page a project gets
// when it has no meeting notes. Round 1 dropped A, the phase stepper. G and H are the hybrids of
// B, the logbook, and D, the one-moment stepper. E, F and C still open by ?variant= but are out
// of the switcher.
//
// Run from the repo root:
//   node prototype/timeline/make.mjs
//     the invented ferry example, written to prototype/timeline/system-map/index.html
//   node prototype/timeline/make.mjs --map <map.json> --timeline <timeline.json> --out <folder>
//     a real project's map with a timeline laid over it. Keep <folder> outside this repo: it is public.
//
// It copies the skill's own template, adds proto.css and proto.js to the copy, and draws the page
// with the skill's own build.mjs, so the variants sit in the real page with its real dock.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const skill = join(here, '..', '..', 'skill', 'zoom-out');
const arg = name => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : null; };
const out = resolve(arg('out') || here);
const map = JSON.parse(readFileSync(resolve(arg('map') || join(skill, 'example-map.json')), 'utf8'));
map.timeline = JSON.parse(readFileSync(resolve(arg('timeline') || join(here, 'timeline.json')), 'utf8'));

let page = readFileSync(join(skill, 'template.html'), 'utf8');
const put = (anchor, text, after) => {
  if (page.split(anchor).length !== 2) throw new Error(`The template no longer has exactly one "${anchor}". Update make.mjs.`);
  page = page.replace(anchor, () => (after ? anchor + text : text + anchor));
};
put('</style>', readFileSync(join(here, 'proto.css'), 'utf8'));
put('const MARKVIEWS =', readFileSync(join(here, 'proto.js'), 'utf8'));
// the prototype opens on the Timeline view
const OPEN = "show(location.hash.slice(1) || 'overview', true);";
put(OPEN, '');
page = page.replace(OPEN, OPEN.replace('overview', 'timeline'));

put('<title>__TITLE__</title>', '');
page = page.replace('<title>__TITLE__</title>', '<title>Zoom-out Timeline Prototype</title>');

mkdirSync(join(out, 'system-map'), { recursive: true });
writeFileSync(join(out, 'system-map', 'template.html'), page);
writeFileSync(join(out, 'system-map', 'map.json'), JSON.stringify(map, null, 2) + '\n');
execFileSync('node', [join(skill, 'build.mjs'), out], { stdio: 'inherit' });
