// PROTOTYPE. Tailwind only for the stepper. Every utility is scoped under .tw so nothing leaks into the page,
// and preflight is off so the page's own element styles stay as they are. The shadcn colour names point at the page's tokens.
module.exports = {
  content: ["./components/**/*.tsx", "./timeline-stepper.tsx"],
  important: ".tw",
  corePlugins: { preflight: false },
  theme: {
    extend: {
      colors: {
        primary: { DEFAULT: "var(--fg)", foreground: "var(--bg)" },
        muted: { DEFAULT: "#2a2a2a", foreground: "var(--muted)" },
      },
    },
  },
};
