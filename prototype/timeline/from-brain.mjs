#!/usr/bin/env node
// PROTOTYPE, throwaway. Reads one project's meeting notes from a notes folder and prints them as timeline events.
// It tests the question "can meeting notes be turned into a timeline by reading files?" on a real set of notes.
//
//   node prototype/timeline/from-brain.mjs --notes <folder of meeting notes> --project <name> [--base <json with phases, end, events>]
//     [--keep <regex>] [--drop <regex>] [--overrides <json>]
//
// --drop removes agreed lines that match, in every note. --keep applies to notes shared with other projects: only the
// lines that match stay, and a shared note with no line left is left out. Both stand in for the picking an agent does.
// --overrides is that picking done by hand: a list of { date, match, title, agreed } or { date, match, drop: true }.
// A note with that date whose title contains `match` takes the title and the agreed lines given, or is left out.
//
// A note counts when its front matter has `projects:` naming the project. The date is the front matter's `date:`,
// the title is the first heading, the people are the front matter's `people:`, and the "agreed" lines are the
// bullets under "## Decided". The output goes to stdout. It holds whatever the notes hold, so keep it out of this repo.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

const arg = name => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : null; };
const notes = resolve(arg('notes') || '.'), project = arg('project');
if (!project) { console.error('Usage: from-brain.mjs --notes <folder> --project <name> [--base <json>]'); process.exit(1); }
const walk = dir => readdirSync(dir).flatMap(n => { const p = join(dir, n); return statSync(p).isDirectory() ? walk(p) : p.endsWith('.md') ? [p] : []; });
const plain = s => s.replace(/\[\[[^\]|]*\|([^\]]*)\]\]/g, '$1').replace(/\[\[(?:[^\]\/]*\/)*([^\]]*)\]\]/g, '$1').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\*\*/g, '').replace(/\s+/g, ' ').trim();

const keep = arg('keep') ? new RegExp(arg('keep'), 'i') : null, drop = arg('drop') ? new RegExp(arg('drop'), 'i') : null;
const overrides = arg('overrides') ? JSON.parse(readFileSync(resolve(arg('overrides')), 'utf8')) : [];
const events = [];
for (const file of walk(notes)) {
  const text = readFileSync(file, 'utf8'), fm = /^---\n([\s\S]*?)\n---/.exec(text);
  if (!fm) continue;
  const line = key => (new RegExp(`^${key}:\\s*(.*)$`, 'm').exec(fm[1]) || [])[1] || '';
  if (!line('projects').includes(`Projects/${project}]]`)) continue;
  const date = line('date').trim(), title = (/^# (.+)$/m.exec(text) || [])[1];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !title) continue;
  const decided = (/^## Decided\s*\n([\s\S]*?)(?=^## |\s*$(?![\s\S]))/m.exec(text) || [])[1] || '';
  const others = (line('projects').match(/Projects\//g) || []).length - 1;
  const agreed = decided.split('\n').filter(l => /^- /.test(l)).map(l => plain(l.slice(2))).filter(l => !(drop && drop.test(l)) && !(others && keep && !keep.test(l)));
  const by = overrides.find(o => o.date === date && plain(title).includes(o.match));
  if (by ? by.drop : others && keep && !agreed.length) continue;
  if (by) { events.push({ date, kind: 'meeting', title: by.title, who: [...line('people').matchAll(/People\/([^\]|]+)/g)].map(m => m[1]), agreed: by.agreed || [], source: `From the meeting note "${plain(title)}"` }); continue; }
  events.push({ date, kind: 'meeting', title: plain(title), who: [...line('people').matchAll(/People\/([^\]|]+)/g)].map(m => m[1]), agreed,
    source: 'Meeting note' + (others ? `, shared with ${others} other project${others > 1 ? 's' : ''}` : '') });
}
events.sort((a, b) => (a.date < b.date ? -1 : 1));
const base = arg('base') ? JSON.parse(readFileSync(resolve(arg('base')), 'utf8')) : {};
console.log(JSON.stringify({ ...base, events: [...events, ...(base.events || [])] }, null, 2));
console.error(`${events.length} meeting notes for ${project}, ${events.reduce((a, e) => a + e.agreed.length, 0)} agreed lines, ${events[0] ? events[0].date : '-'} to ${events.length ? events[events.length - 1].date : '-'}`);
