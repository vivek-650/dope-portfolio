# Vivek Anand Portfolio

A portfolio that tells a story instead of listing one. It opens as a half-closed laptop on a white desk; the lid lifts, the site is on its screen, and the camera walks in until the screen is the page. A small 3D Vivek lives inside.

## What's in it

- **The film** ([src/components/laptop](./src/components/laptop)): a WebGL laptop with the real, live page projected onto its lid, so there is no cut. Any scroll, key or tap hurries it along. "Close the laptop" in the footer plays it backwards. Skipped for reduced motion, deep links and browsers without WebGL2.
- **The little man** ([src/components/mini](./src/components/mini)): walks, talks, thinks, fixes his glasses, can be poked and picked up, and sometimes sits cross-legged with his headphones on and plays a match in four-finger claw. What he says is in [lines.ts](./src/components/mini/lines.ts). Any element with `data-perch="<scene>"` is a floor he can stand on.
- **The story**: a road with highway milestones, from [src/data/story.ts](./src/data/story.ts). Work, projects and links come from [src/data/resume.tsx](./src/data/resume.tsx).
- **Four games on one big phone** ([src/components/arcade](./src/components/arcade)): Aim, Type, Match and Tap, with shared leaderboards.
- Blog in MDX, Umami visitor count, light and dark (it's a lamp).

## Type

[Anek](https://github.com/EkType/Anek) by Ek Type, Mumbai, under the SIL Open Font License 1.1. One family: wide for display, normal for reading, condensed inside the games. The Devanagari file holds only the town names on the milestones, so a new town needs a new subset.

## Rebuilding the 3D model

The figure is sculpted in code, so his hair, beard, shirt and colours are numbers in [tools/mini-vivek/build.py](./tools/mini-vivek/build.py):

```bash
pip install numpy scipy scikit-image trimesh fast-simplification
python tools/mini-vivek/build.py /tmp/vivek-raw.glb
npx gltfpack -i /tmp/vivek-raw.glb -o public/models/vivek.glb -cc -kn -km -vp 14 -vn 10 -vc 8
```

Glasses, eyes, mouths and the phone are built at runtime in [figure.ts](./src/components/mini/figure.ts).

## Tech Stack

- Next.js 16
- React 19
- TypeScript
- Tailwind CSS 4
- Motion
- three.js
- Neon Postgres (`@neondatabase/serverless`)
- Umami Analytics

## Project Routes

- Home: `/`
- Work: `/work`
- Projects: `/projects`
- Resume: `/resume`
- Blog: `/blog`
- AimLab: `/aimlab`
- AimLab Leaderboard: `/aimlab/leaderboard`
- Click: `/click`
- Click Leaderboard: `/click/leaderboard`
- Match: `/color-match`
- Match Leaderboard: `/color-match/leaderboard`
- Typing: `/typing`
- Typing Leaderboard: `/typing/leaderboard`

## Local Development

1. Install dependencies:

```bash
pnpm install
```

2. Create environment file:

```bash
cp .env.example .env.local
```

3. Start dev server:

```bash
pnpm dev
```

4. Open `http://localhost:3000`

## Environment Variables

### Core

- `DATABASE_URL` - Neon/Postgres connection string used by score + leaderboard APIs

### Umami (Client Tracking)

- `NEXT_PUBLIC_UMAMI_SCRIPT_URL` - Example: `https://cloud.umami.is/script.js`
- `NEXT_PUBLIC_UMAMI_WEBSITE_ID` - Website ID from Umami dashboard
- `NEXT_PUBLIC_UMAMI_DOMAINS` - Optional comma-separated domains

### Umami (Server-side Lifetime Visitors)

Use one authentication method:

- `UMAMI_API_KEY` (recommended)
- or `UMAMI_BEARER_TOKEN`
- or `UMAMI_USERNAME` + `UMAMI_PASSWORD`

Optional:

- `UMAMI_API_URL` - Explicit Umami API base URL. If omitted, derived from `NEXT_PUBLIC_UMAMI_SCRIPT_URL`.

## Analytics Integration Notes

- Global tracking script is mounted in root layout via [src/components/analytics/umami-analytics.tsx](./src/components/analytics/umami-analytics.tsx)
- Lifetime visitors are fetched from [src/app/api/analytics/umami/visitors/route.ts](./src/app/api/analytics/umami/visitors/route.ts)
- Footer displays lifetime total in [src/components/footer.tsx](./src/components/footer.tsx)
- Integration degrades gracefully when analytics credentials are missing

## Game APIs

### `POST /api/score`

Accepted `gameType` values:

- `click`
- `typing`
- `aimlab`
- `colormatch`

Payload fields vary by game and are validated server-side (`score`, `wpm`, `accuracy`, `durationMs`).

### `GET /api/leaderboard?game=...`

Accepted `game` query values:

- `click`
- `typing`
- `aimlab`
- `colormatch`

Returns top 10 entries per game strategy. If not enough records exist, the API pads with synthetic entries for fuller UX.

## Content Editing

- Personal/profile configuration: [src/data/resume.tsx](./src/data/resume.tsx)
- Blog posts: [content](./content)

## Scripts

- `pnpm dev` - Run development server
- `pnpm build` - Build for production
- `pnpm start` - Start production server
- `pnpm lint` - Run ESLint
- `pnpm lint:fix` - Auto-fix lint issues

## License

MIT License. See [LICENSE](./LICENSE).
