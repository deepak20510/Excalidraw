export type CanvasThemeId =
  | "default"
  | "dracula"
  | "nord"
  | "solarized-dark"
  | "solarized-light"
  | "paper";

export interface CanvasTheme {
  id: CanvasThemeId;
  name: string;
  isDark: boolean;
  canvasBg: string;
  defaultStroke: string;
  minimapBg: string;
  strokePresets: string[];
  fillPresets: string[];
}

export const CANVAS_THEMES: CanvasTheme[] = [
  {
    id: "default",
    name: "Obsidian",
    isDark: true,
    canvasBg: "#07080f",
    defaultStroke: "#f2efe9",
    minimapBg: "rgba(15, 18, 34, 0.9)",
    strokePresets: [
      "#f2efe9",
      "#94a3b8",
      "#ef4444",
      "#f97316",
      "#eab308",
      "#22c55e",
      "#06b6d4",
      "#3b82f6",
      "#8b5cf6",
      "#ec4899",
    ],
    fillPresets: [
      "rgba(239, 68, 68, 0.3)",
      "rgba(249, 115, 22, 0.3)",
      "rgba(234, 179, 8, 0.3)",
      "rgba(34, 197, 94, 0.3)",
      "rgba(59, 130, 246, 0.3)",
      "rgba(168, 85, 247, 0.3)",
    ],
  },
  {
    id: "dracula",
    name: "Dracula",
    isDark: true,
    canvasBg: "#282a36",
    defaultStroke: "#f8f8f2",
    minimapBg: "rgba(33, 34, 44, 0.92)",
    strokePresets: [
      "#f8f8f2",
      "#6272a4",
      "#ff5555",
      "#ffb86c",
      "#f1fa8c",
      "#50fa7b",
      "#8be9fd",
      "#bd93f9",
      "#ff79c6",
      "#44475a",
    ],
    fillPresets: [
      "rgba(255, 85, 85, 0.28)",
      "rgba(255, 184, 108, 0.28)",
      "rgba(241, 250, 140, 0.25)",
      "rgba(80, 250, 123, 0.25)",
      "rgba(139, 233, 253, 0.25)",
      "rgba(189, 147, 249, 0.28)",
    ],
  },
  {
    id: "nord",
    name: "Nord",
    isDark: true,
    canvasBg: "#2e3440",
    defaultStroke: "#eceff4",
    minimapBg: "rgba(36, 41, 51, 0.92)",
    strokePresets: [
      "#eceff4",
      "#d8dee9",
      "#bf616a",
      "#d08770",
      "#ebcb8b",
      "#a3be8c",
      "#88c0d0",
      "#81a1c1",
      "#5e81ac",
      "#b48ead",
    ],
    fillPresets: [
      "rgba(191, 97, 106, 0.28)",
      "rgba(208, 135, 112, 0.28)",
      "rgba(235, 203, 139, 0.25)",
      "rgba(163, 190, 140, 0.25)",
      "rgba(136, 192, 208, 0.25)",
      "rgba(180, 142, 173, 0.28)",
    ],
  },
  {
    id: "solarized-dark",
    name: "Solarized Dark",
    isDark: true,
    canvasBg: "#002b36",
    defaultStroke: "#eee8d5",
    minimapBg: "rgba(0, 33, 43, 0.92)",
    strokePresets: [
      "#eee8d5",
      "#93a1a1",
      "#dc322f",
      "#cb4b16",
      "#b58900",
      "#859900",
      "#2aa198",
      "#268bd2",
      "#6c71c4",
      "#d33682",
    ],
    fillPresets: [
      "rgba(220, 50, 47, 0.28)",
      "rgba(203, 75, 22, 0.28)",
      "rgba(181, 137, 0, 0.25)",
      "rgba(133, 153, 0, 0.25)",
      "rgba(42, 161, 152, 0.25)",
      "rgba(38, 139, 210, 0.28)",
    ],
  },
  {
    id: "solarized-light",
    name: "Solarized Light",
    isDark: false,
    canvasBg: "#fdf6e3",
    defaultStroke: "#073642",
    minimapBg: "rgba(238, 232, 213, 0.92)",
    strokePresets: [
      "#073642",
      "#586e75",
      "#dc322f",
      "#cb4b16",
      "#b58900",
      "#859900",
      "#2aa198",
      "#268bd2",
      "#6c71c4",
      "#d33682",
    ],
    fillPresets: [
      "rgba(220, 50, 47, 0.22)",
      "rgba(203, 75, 22, 0.22)",
      "rgba(181, 137, 0, 0.20)",
      "rgba(133, 153, 0, 0.20)",
      "rgba(42, 161, 152, 0.20)",
      "rgba(38, 139, 210, 0.22)",
    ],
  },
  {
    id: "paper",
    name: "Paper",
    isDark: false,
    canvasBg: "#f7f4ee",
    defaultStroke: "#14183a",
    minimapBg: "rgba(239, 233, 223, 0.92)",
    strokePresets: [
      "#14183a",
      "#5e554a",
      "#dc2626",
      "#ea580c",
      "#ca8a04",
      "#16a34a",
      "#0891b2",
      "#2742d6",
      "#7c3aed",
      "#db2777",
    ],
    fillPresets: [
      "rgba(220, 38, 38, 0.20)",
      "rgba(234, 88, 12, 0.20)",
      "rgba(202, 138, 4, 0.20)",
      "rgba(22, 163, 74, 0.20)",
      "rgba(39, 66, 214, 0.20)",
      "rgba(124, 58, 237, 0.20)",
    ],
  },
];

export const CANVAS_THEME_STORAGE_KEY = "draftboard-canvas-theme";

export function getCanvasTheme(id: string | null | undefined): CanvasTheme {
  return CANVAS_THEMES.find((t) => t.id === id) ?? CANVAS_THEMES[0]!;
}
