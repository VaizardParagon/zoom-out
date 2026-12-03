// Tailwind for the Timeline's stepper only. Every utility is scoped under .tw so nothing reaches the rest of the page,
// and preflight is off so the page's own element styles stay as they are. The colour names point at the page's tokens.
module.exports = {
  content: ["./components/**/*.tsx", "./timeline-stepper.tsx"],
  important: ".tw",
  corePlugins: { preflight: false, animation: false },
  theme: {
    extend: {
      colors: {
        primary: { DEFAULT: "var(--fg)", foreground: "var(--bg)" },
        muted: { DEFAULT: "#2a2a2a", foreground: "var(--muted)" },
        accent: "var(--accent)",
        page: "var(--bg)",
        line: "var(--line)",
        raised: "var(--card-2)",
      },
    },
  },
};
