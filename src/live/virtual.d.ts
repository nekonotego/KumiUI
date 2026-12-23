declare module "virtual:kumi-live" {
  /** src/live/entry.tsx built into one script (vite.live.ts) */
  export const code: string;
  /** every string the script's components may say: [group, Chinese source] */
  export const keys: [string, string][];
  /** every class name the script's components can draw */
  export const classes: string[];
}
