import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        aqua: {
          50: "#f0f9fa",
          100: "#d9f0f3",
          200: "#b7e1e8",
          300: "#85cbd7",
          400: "#4cabbe",
          500: "#308ea3",
          600: "#2a7389",
          700: "#285e70",
          800: "#274e5e",
          900: "#244250",
          950: "#132a35",
        },
      },
    },
  },
  plugins: [],
};

export default config;
