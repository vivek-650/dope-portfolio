# Vivek Anand Portfolio

A portfolio about a person, not a résumé. It opens as a half-closed laptop on a white desk; the lid lifts, the site is on its screen, and the camera walks in until the screen is the page. A small 3D Vivek lives inside. The page itself stays quiet: white, one typeface, one red, soft grey cards. Everything that has a colour is a real object.

## What's in it

- **The film** ([src/components/laptop](./src/components/laptop)): a WebGL laptop with the real, live page projected onto its lid, so there is no cut. Any scroll, key or tap hurries it along. "Close the laptop" in the footer plays it backwards. Skipped for reduced motion, deep links and browsers without WebGL2.
- **The little man** ([src/components/mini](./src/components/mini)): walks, talks, thinks, fixes his glasses, can be poked and picked up, and sometimes sits cross-legged with his headphones on and plays a match in four-finger claw. What he says is in [lines.ts](./src/components/mini/lines.ts). Any element with `data-perch="<scene>"` is a floor he can stand on.
- **The story**: a road with highway milestones, from [src/data/story.ts](./src/data/story.ts). Work, projects and links come from [src/data/resume.tsx](./src/data/resume.tsx).
- **What I'm like** ([me.tsx](./src/components/home/me.tsx)): six cards, six objects. The compass follows your cursor and the clock shows the real time in India.
- **The objects** ([public/real](./public/real)): rendered in Blender, see below.
- **Four games on one big phone** ([src/components/arcade](./src/components/arcade)): Aim, Type, Match and Tap, with shared leaderboards.
- Blog in MDX, Umami visitor count, light and dark (it's a lamp).

## Type

[Instrument Sans](https://github.com/Instrument/instrument-sans), under the SIL Open Font License 1.1. The big names also use its width axis (75 to 100): letters stretch near your cursor, and near him.

## Rebuilding the 3D model

The figure is made in code, in [tools/mini-vivek](./tools/mini-vivek): `human.py` shapes the body, `tailor.py` cuts and drapes the clothes with Blender's cloth solver, `groom.py` paints the skin and combs the hair, `build.py` puts it together. It needs a checkout of [makehuman](https://github.com/makehumancommunity/makehuman) for the base mesh.

```bash
pip install bpy numpy scipy pillow
export MAKEHUMAN=/path/to/makehuman WORK=/tmp/vivek
for piece in denim tee shirt; do python tools/mini-vivek/build.py cloth $piece; done
python tools/mini-vivek/build.py figure
npx gltfpack -i $WORK/vivek-raw.glb -o public/models/vivek.glb -cc -kn -km -kv -vp 14 -vn 10 -vc 8 -vtf
```

Eyes, glasses and the phone are built at runtime in [figure.ts](./src/components/mini/figure.ts). The build also writes `measure.json`, which the rig and the poses read, so a taller man still stands on the floor.

## Rebuilding the objects

[tools/props](./tools/props) renders the milestones, the road, the doors and everything on the cards. `decals.cjs` makes the lettering, `props.py` takes the pictures. A new town on the road needs its name in `decals.cjs`; the two Anek fonts in there are only for that.

## Credits

- Base body mesh: [MakeHuman](https://github.com/makehumancommunity/makehuman), CC0.
- Scanned objects, surfaces, studio light and the landscape: [Poly Haven](https://polyhaven.com), CC0.
- Milestone lettering: [Anek](https://github.com/EkType/Anek) by Ek Type, SIL Open Font License 1.1.
- Handwriting: [Caveat](https://github.com/googlefonts/caveat), SIL Open Font License 1.1.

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
