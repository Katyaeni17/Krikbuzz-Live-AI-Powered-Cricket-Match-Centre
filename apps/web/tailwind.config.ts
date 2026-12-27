import type { Config } from "tailwindcss";
export default { content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"], theme: { extend: { colors: { ink: "#080f1b", panel: "#111d2d", pitch: "#91f27a", muted: "#8ea0b7" }, boxShadow: { glow: "0 0 30px rgba(145,242,122,.12)" } } }, plugins: [] } satisfies Config;
