import { appendFileSync, readFileSync } from 'node:fs';

function appendNotices(bundle, files) {
  const notices = files.map(file => {
    const license = readFileSync(new URL(file, import.meta.url), 'utf8');
    return `${file}\n${license.trimEnd()}`;
  });
  appendFileSync(new URL(`../skill/zoom-out/${bundle}`, import.meta.url), `\n/*! Third-party notices\n\n${notices.join('\n\n')}\n*/\n`);
}

appendNotices('timeline-stepper.js', [
  'node_modules/@radix-ui/react-icons/LICENSE',
  'node_modules/clsx/license',
  'node_modules/lucide-react/LICENSE',
  'licenses/feather-LICENSE',
  'licenses/origin-ui-LICENSE',
  'node_modules/react/LICENSE',
  'node_modules/react-dom/LICENSE',
  'node_modules/scheduler/LICENSE',
  'node_modules/tailwind-merge/LICENSE.md',
]);
appendNotices('timeline-stepper.css', ['node_modules/tailwindcss/LICENSE']);
