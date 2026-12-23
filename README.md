# abarena

Auto battle arenas for code. A battler is one TypeScript file. You, or
more often your coding agent, read [BATTLER.md](BATTLER.md) and the
arena's own file, write the battler, run matches, read what happened
and write it again. Nobody plays by hand and no model is called during
a match.

- [BATTLER.md](BATTLER.md): the contract, for whoever writes a battler
- [TODO.md](TODO.md): done, doing, to do

## Rules of the project

1. A battler knows only what it is shown. It answers; the arena decides.
2. A match is a function of its arena, config and battlers: the same
   give the same log, byte for byte.
3. The log is the one thing a match leaves. The replay and every tool
   read it and nothing else.
4. An author needs no browser: what a match says can be read as text.
5. There are several arenas. A game is one folder under `src/arenas`
   that fills in `Arena` (`src/arena.ts`); nothing outside that folder
   knows its rules.
6. No server. A match runs where its author is: in their terminal or
   in their browser, battlers and all. The page is static files.

## Layout

```
src/arena.ts          what an arena is
src/arenas.ts         the arenas there are
src/arenas/battle/    a battle royale: the world, its bots, its texts, its view, its README
src/arenas/dummy/     a second arena, as small as one gets
src/match.ts          runMatch and the log, for any arena
src/load.ts           a battler from its text, run where the match is played
src/report.ts         what a log says, as text
src/cli.ts            pnpm match, pnpm inspect
src/web/              the page: paste a battler, play the match in the browser, watch the replay
examples/             a battler per arena to start from
test/
```

## Run

Node 22.18+ and pnpm.

```sh
pnpm install
pnpm test
pnpm build    # typecheck, and the page into dist/
pnpm match    # see BATTLER.md
pnpm dev      # the page
```
