# The Timeline's stepper is a bundled React component

The system map page is one plain HTML file with no framework and no build step. The Timeline's stepper is the exception: it is a React component from 21st.dev, used unchanged, bundled with React and its Tailwind classes into one script that ships ready-made inside the skill and that `build.mjs` puts into the page. Harvey chose this on 3 December 2026 so the stepper is the real component and looks the same in every project, where a hand-drawn copy in the page's own HTML and CSS would drift from it.

## Considered Options

- **A hand-drawn copy in plain HTML and CSS.** No added weight and no build step. Rejected: it is an imitation that has to be kept in step with the original by eye.
- **Loading React and Tailwind from a CDN in the page.** Rejected: the page must work offline as `index.html`, and the published page's content policy allows only a short list of script hosts.

## Consequences

- A page with a Timeline is about 330 KB. A page without one is about 140 KB.
- People who install the skill need nothing extra. The bundle is committed ready-made.
- Changing the stepper needs `npm` in this repository to rebuild the bundle. Nothing else in the skill needs it.
- The component's Tailwind classes are scoped under one class and Tailwind's page reset is off, so the rest of the page keeps its own styles.
- A map without a Timeline gets the page without the bundle, the way a map without access tables gets the page without their code.
