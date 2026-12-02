/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        obsidian: "#07090F",
        nebula: "#0E1528",
        gold: "#F5B041",
        star: "#FFF8E7",
        beacon: "#38BDF8",
        amber: "#FF9F1C",
      },
      fontFamily: {
        sans: ["'DM Sans'", "system-ui", "sans-serif"],
        serif: ["Fraunces", "Georgia", "serif"],
        reading: ["'Source Serif 4'", "Georgia", "serif"],
      },
    },
  },
  plugins: [],
};
