# abarena

## Done

- A battler is one TypeScript file; no model plays (before: 0ac8a95).
- Several arenas behind one interface: `battle`, and `dummy` to keep it honest.
- Matches run where the author is, in Node and in the page's worker; no server.
  (The server-side sandbox on Cloudflare Dynamic Workers is at dec4a75.)
- `pnpm match`, `pnpm inspect`, the page.
- A coding agent given only the docs wrote a battle battler that beat both bots.

## Doing

- Nothing.

## To do

- Look at the page in a browser: both arenas, a pasted battler, one that loops, a dropped log.
- battle: a decision every tick and a turn by an angle.
- Put `dist/` on a static host.
- Asked for by the agent: a spread of places, per-shot outcomes in `inspect`, a text map of a tick, an A/B of two battlers on the same seeds, a type check of the file.
