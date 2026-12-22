import type { Config } from "tailwindcss";

// Lets token colours take Tailwind opacity modifiers, e.g. bg-primary/10.
const token = (name: string) => `color-mix(in srgb, var(${name}) calc(<alpha-value> * 100%), transparent)`;

const config: Config = {
  darkMode: "class",
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./lib/**/*.{ts,tsx}"
  ],
  theme: {
    extend: {
      colors: {
        background: token("--background"),
        foreground: token("--foreground"),
        card: token("--card"),
        "card-foreground": token("--card-foreground"),
        popover: token("--popover"),
        "popover-foreground": token("--popover-foreground"),
        primary: token("--primary"),
        "primary-foreground": token("--primary-foreground"),
        secondary: token("--secondary"),
        "secondary-foreground": token("--secondary-foreground"),
        accent: token("--accent"),
        "accent-foreground": token("--accent-foreground"),
        muted: token("--muted-surface"),
        "muted-foreground": token("--muted-foreground"),
        border: "var(--border-token)",
        input: token("--input"),
        ring: "var(--ring)",
        destructive: token("--destructive"),
        "destructive-foreground": token("--destructive-foreground"),
        success: token("--success"),
        warning: token("--warning"),
        gold: token("--gold"),
        live: token("--live"),
        "live-foreground": token("--live-foreground")
      },
      borderRadius: {
        card: "var(--radius-card)",
        control: "var(--radius-control)",
        "2xl": "var(--radius-control)",
        "3xl": "var(--radius-card)"
      },
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "sans-serif"]
      },
      boxShadow: {
        soft: "var(--shadow-soft)",
        strong: "var(--shadow-strong)"
      },
      animation: {
        confetti: "confetti 2.8s ease-out forwards"
      },
      keyframes: {
        confetti: {
          "0%": { transform: "translateY(-20px) rotate(0deg)", opacity: "1" },
          "100%": { transform: "translateY(280px) rotate(320deg)", opacity: "0" }
        }
      }
    }
  },
  plugins: []
};

export default config;
