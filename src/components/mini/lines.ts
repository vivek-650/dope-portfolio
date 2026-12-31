/** `>` marks a thought; everything else is said out loud. */
export const LINES: Record<string, string[]> = {
  hero: [
    "Same guy, fewer pixels between us.",
    "Go on, scroll. I'll walk.",
    ">Is my hair okay? It's always like this.",
    ">I should fix that one pixel.",
    "You can pick me up, by the way. Gently.",
    ">One more episode, then work.",
  ],
  road: [
    "Keep scrolling. My legs run on it.",
    ">White shoes were a bad choice for this walk.",
  ],
  me: [
    "The time on that clock is real. Go check.",
    ">Left. No, right. Okay, left.",
    "Read the red ink. That's the important part.",
    ">Half past one is basically morning.",
    "If it breaks, call me. It's written there.",
  ],
  things: [
    "Tell it what to do. It listens better than I do.",
    ">I still open these to check they're alive.",
    "Tap a frame. They all have a story.",
  ],
  lid: ["Peel them, move them. I never put them on straight.", ">There's always room for one more sticker."],
  contact: ["DMs open. I actually reply.", "Say hi. I'm nicer at full size.", ">Please be an interesting project."],
  page: [">Quiet in here.", "The home page has the good stuff.", ">I know a shortcut. It's called Home."],
  lost: ["I looked. Nothing here.", ">Did I delete this page?", "Let's go home."],
  poke: ["Oi!", "That tickles.", "Hey, I'm walking here.", "I felt that.", "Careful, I just ironed this."],
  held: ["Put me down!", "Whoa, whoa, whoa.", "I can see your tabs from here."],
  landed: ["Ten out of ten.", "Never do that again. Okay, once more.", "Glasses still on. Good."],
};

export const ROAD_LINES = [
  ">One more video, then I sleep. I did not sleep.",
  "I want to know why it works. Not just that it works.",
  "Somebody had to decide. I put my hand up.",
  "I like making the pieces other people build with.",
  "Three doors. Try the handles.",
  ">Still tinkering. Better tools now.",
];

type Beat = { heat: number; for: number; say?: string; end?: "win" | "lose" };

/** Short matches, told the way everyone tells them. */
export const MATCHES: Beat[][] = [
  [
    { heat: 0.15, for: 3.5, say: "Loot fast. Zone is coming." },
    { heat: 0.5, for: 3.5, say: "Footsteps. Left side." },
    { heat: 1, for: 4.5, say: "Enemy ahead! Cover de, cover de!" },
    { heat: 0, for: 3.2, say: "Winner winner, chicken dinner!", end: "win" },
  ],
  [
    { heat: 0.2, for: 3.5, say: "Last match. Pakka." },
    { heat: 0.9, for: 4, say: "One knocked! Push, push!" },
    { heat: 1, for: 3, say: "Bhai, revive de!" },
    { heat: 0, for: 3.4, say: "It was the ping. It's always the ping.", end: "lose" },
  ],
  [
    { heat: 0.1, for: 4, say: ">Four fingers, zero mercy." },
    { heat: 0.7, for: 4.2, say: "He's behind the tree. Trust me." },
    { heat: 0, for: 3.2, say: "He was not behind the tree.", end: "lose" },
  ],
];
