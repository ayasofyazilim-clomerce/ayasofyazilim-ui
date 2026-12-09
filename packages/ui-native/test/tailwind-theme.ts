/**
 * React Native Reusables' "new-york" token setup, as an app on the stack
 * has it (tailwind.config.js colours + global.css variables). Light and dark
 * use different hues so a test can tell which token a colour came from.
 */
export const tokensCss = `
@tailwind base;
@tailwind components;
@tailwind utilities;

:root {
  --background: 0 0% 100%;
  --foreground: 10 10% 4%;
  --muted-foreground: 20 20% 45%;
  --border: 30 30% 90%;
  --input: 40 40% 90%;
  --accent: 50 50% 96%;
  --primary: 60 60% 9%;
  --primary-foreground: 70 70% 98%;
  --destructive: 80 80% 60%;
  --radius: 0.625rem;
}
.dark:root {
  --background: 110 10% 4%;
  --foreground: 120 20% 98%;
  --muted-foreground: 130 30% 64%;
  --border: 140 40% 15%;
  --input: 150 50% 15%;
  --accent: 160 60% 15%;
  --primary: 170 70% 98%;
  --primary-foreground: 180 80% 9%;
  --destructive: 190 90% 59%;
}
`;

const token = (name: string) => `hsl(var(--${name}))`;

export const tailwindTheme = {
  extend: {
    colors: {
      border: token("border"),
      input: token("input"),
      background: token("background"),
      foreground: token("foreground"),
      accent: { DEFAULT: token("accent") },
      primary: { DEFAULT: token("primary"), foreground: token("primary-foreground") },
      destructive: { DEFAULT: token("destructive") },
      muted: { foreground: token("muted-foreground") },
    },
    borderRadius: {
      lg: "var(--radius)",
      md: "calc(var(--radius) - 2px)",
      sm: "calc(var(--radius) - 4px)",
    },
  },
};
