import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        void: {
          950: "#000000",
          900: "#07040f",
          800: "#0d0818",
          700: "#161022",
        },
        neon: {
          purple: "rgb(178 75 255 / <alpha-value>)",
          violet: "rgb(124 58 237 / <alpha-value>)",
          magenta: "rgb(232 121 249 / <alpha-value>)",
          pink: "rgb(240 171 252 / <alpha-value>)",
          deep: "rgb(106 27 154 / <alpha-value>)",
        },
        mist: {
          100: "rgb(245 243 255 / <alpha-value>)",
          200: "rgb(221 214 254 / <alpha-value>)",
          400: "rgb(167 139 250 / <alpha-value>)",
          500: "rgb(196 181 253 / <alpha-value>)",
        },
        coral: {
          500: "#fb7185",
          600: "#e11d48",
        },
      },
      fontFamily: {
        display: ["var(--font-inter)", "sans-serif"],
        body: ["var(--font-inter)", "sans-serif"],
        mono: ["var(--font-jetbrains)", "ui-monospace", "monospace"],
      },
      boxShadow: {
        glow: "none",
        "glow-sm": "none",
        card: "0 12px 40px -20px rgba(0, 0, 0, 0.55)",
      },
      backgroundImage: {
        "binary-fade":
          "linear-gradient(180deg, rgba(0,0,0,0.15) 0%, rgba(0,0,0,0.85) 100%)",
      },
    },
  },
  plugins: [],
};

export default config;
