/** Everything needed to rename or recolor the app lives in this file. */
export const brand = {
  name: "GasSpotter",
  tagline: "Compare gas prices near you",
  description: "Find the lowest gas price nearby. Free, independent, no account needed.",
} as const;

/**
 * Colors borrow from road signs: guide-sign green for the brand and the lowest
 * price, warning yellow for anything the driver should be careful about.
 */
export const theme = {
  light: {
    page: "#eef1f0",
    surface: "#ffffff",
    ink: "#14201c",
    muted: "#52605a",
    line: "#d3dad7",
    control: "#dfe5e2",
    "control-hover": "#d2dad6",
    "control-on": "#ffffff",
    sign: "#00573f",
    "sign-ink": "#ffffff",
    accent: "#00573f",
    "accent-ink": "#ffffff",
    caution: "#ffcd00",
    "caution-ink": "#1b1700",
    warn: "#855000",
    danger: "#b3261e",
  },
  dark: {
    page: "#0e1412",
    surface: "#18201d",
    ink: "#e9efec",
    muted: "#9daba5",
    line: "#2d3834",
    control: "#222c28",
    "control-hover": "#2d3934",
    "control-on": "#3d4c46",
    sign: "#00604a",
    "sign-ink": "#ffffff",
    accent: "#5fd0a5",
    "accent-ink": "#06251b",
    caution: "#ffcd00",
    "caution-ink": "#1b1700",
    warn: "#f0b650",
    danger: "#ff8a80",
  },
} as const;

const toVars = (colors: Record<string, string>) =>
  Object.entries(colors).map(([name, value]) => `--${name}:${value}`).join(";");

export const themeCss =
  `:root{color-scheme:light;${toVars(theme.light)}}` +
  `:root[data-theme=dark]{color-scheme:dark;${toVars(theme.dark)}}`;
