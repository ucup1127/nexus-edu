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
        // Fresh Clean Light Palette
        canvas: "#F4F7FC",
        surface: "#FFFFFF",
        surfaceSoft: "#F8FAFF",
        ink: "#131C2E",
        muted: "#64748B",
        subtle: "#E6ECF5",
        brand: {
          DEFAULT: "#1D6BFF",
          hover: "#1557DB",
          soft: "#EBF2FF",
          tint: "#D7E8FF",
        },
        pastel: {
          purpleBg: "#F1ECFF",
          purpleText: "#7C4DFF",
          coralBg: "#FFEBEB",
          coralText: "#F45B5B",
          mintBg: "#E8F9EE",
          mintText: "#16A34A",
          amberBg: "#FFF4E0",
          amberText: "#EA8C00",
        },
      },
      fontFamily: {
        display: ["var(--font-plus-jakarta)", "system-ui", "sans-serif"],
        sans: ["var(--font-inter)", "system-ui", "sans-serif"],
        mono: ["var(--font-jetbrains)", "monospace"],
      },
      boxShadow: {
        card: "0 2px 12px -2px rgba(19, 28, 46, 0.05), 0 1px 3px 0 rgba(19, 28, 46, 0.03)",
        float: "0 10px 30px -6px rgba(29, 107, 255, 0.16)",
      },
    },
  },
  plugins: [],
};

export default config;
