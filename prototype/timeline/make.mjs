#!/usr/bin/env node
// PROTOTYPE, throwaway. Not part of the skill and never installed.
// Question: what should the Timeline view of the system map look like?
// Plan: one Timeline view on a new "Timeline" tab in the real page's dock. Harvey picked H: a
// stepper of moments at the left, one moment large at the right. The yellow bar at the top
// switches to H's parents (B, D), turns meeting notes off, and groups H's stepper by phase or by
// week. The rejected variants (A is gone; L, G, E, F, C) still open with ?variant=.
//
// Run from the repo root:
//   node prototype/timeline/make.mjs
//     the invented ferry example, written to prototype/timeline/system-map/index.html
//   node prototype/timeline/make.mjs --map <map.json> --timeline <timeline.json> --out <folder>
//     a real project's map with a timeline laid over it. Keep <folder> outside this repo: it is public.
//
// It copies the skill's own template, adds proto.css and proto.js to the copy, and draws the page
// with the skill's own build.mjs, so the variants sit in the real page with its real dock.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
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
// The stepper in variant H is a React component from 21st.dev. stepper/ bundles it, with React and its Tailwind
// classes, into one script and one stylesheet, and both go into the page so it stays a single file.
const stepper = join(here, 'stepper');
if (!existsSync(join(stepper, 'node_modules'))) execFileSync('npm', ['install', '--no-audit', '--no-fund', '--loglevel=error'], { cwd: stepper, stdio: 'inherit' });
execFileSync('npm', ['run', '--silent', 'build'], { cwd: stepper, stdio: ['ignore', 'ignore', 'inherit'] });
const bundle = readFileSync(join(stepper, 'dist', 'stepper.js'), 'utf8').replace(/<\/script/gi, '<\\/script');
put('</style>', readFileSync(join(here, 'proto.css'), 'utf8') + readFileSync(join(stepper, 'dist', 'stepper.css'), 'utf8') + '\n');
put('const MARKVIEWS =', bundle + '\n' + readFileSync(join(here, 'proto.js'), 'utf8'));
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
