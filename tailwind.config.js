module.exports = {
  content: ["./src/**/*.{ts,tsx,js,jsx}"],
  theme: {
    extend: {
      fontFamily: { sans: ["var(--font-sans)", "system-ui", "sans-serif"] },
      colors: {
        brand: {
          green: "#1d6334",
          "green-dark": "#12421f",
          "green-soft": "#e3f0df",
          navy: "#22356b",
          "navy-soft": "#e4e9f7",
          yellow: "#ffcb2e",
        },
        ink: "#16201a",
        muted: "#53605a",
        line: "#d9dfd9",
      },
      typography: {
        DEFAULT: {
          css: {
            pre: { whiteSpace: "pre-wrap", wordBreak: "break-word" },
            code: { whiteSpace: "pre-wrap" },
          },
        },
      },
    },
  },
  plugins: [require("@tailwindcss/typography"), require("tailwind-scrollbar")],
};
