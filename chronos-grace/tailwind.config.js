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
        sans: ["Inter", "system-ui", "sans-serif"],
        serif: ["'Cormorant Garamond'", "Georgia", "serif"],
        reading: ["Literata", "Georgia", "serif"],
      },
    },
  },
  plugins: [],
};
