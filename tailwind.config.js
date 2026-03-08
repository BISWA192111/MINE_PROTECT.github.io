/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        mine: {
          bg:      "#0d1117",
          card:    "#1c2230",
          border:  "#30363d",
          sidebar: "#161b22",
          safe:    "#00cc44",
          warn:    "#ffaa00",
          crit:    "#ff2222",
          text:    "#e6edf3",
          muted:   "#8b949e",
          accent:  "#1f6feb",
        },
      },
      animation: {
        pulse2: "pulse 1s cubic-bezier(0.4,0,0.6,1) infinite",
        blink:  "blink 1.2s step-start infinite",
      },
      keyframes: {
        blink: {
          "0%, 100%": { opacity: "1" },
          "50%":      { opacity: "0.4" },
        },
      },
    },
  },
  plugins: [],
};
