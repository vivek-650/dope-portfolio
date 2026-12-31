/** What the page can read about the little man, and what it can tell him. */
export const mini = {
  /** Feet, in viewport pixels. -1 until he has arrived. */
  x: -1,
  y: -1,
  walking: false,
};

export type MiniEvent = {
  say?: string;
  think?: string;
  act?: "wave" | "cheer" | "shrug" | "shades" | "jump";
};

export const tellMini = (detail: MiniEvent) => window.dispatchEvent(new CustomEvent<MiniEvent>("mini", { detail }));
