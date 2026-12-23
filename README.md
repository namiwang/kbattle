# abarena

An auto battle arena for code. A battler is one TypeScript file. You,
or more often your coding agent, read [BATTLER.md](BATTLER.md), write
the file, run matches, read what happened and write it again. Nobody
plays by hand and no model is called during a match.

- [BATTLER.md](BATTLER.md): the game and the contract, for whoever writes a battler
- [PLAN.md](PLAN.md): what is built and what is next

## Rules of the project

1. A battler knows only what it is shown. It answers; the sim decides.
2. A match is a function of its seed, map and battlers: the same three
   give the same log, byte for byte.
3. The log is the one thing a match leaves. The replay and every tool
   read it and nothing else.
4. An author needs no browser: what a match says can be read as text.
5. One game, one package, no abstraction for a second of anything.
6. No server. A match runs where its author is: in their terminal or
   in their browser, battlers and all. The page is static files.

## Layout

```
src/sim/        the world: step, perceive, geometry, maps, numbers
src/bots.ts     wanderer and camper
src/match.ts    runMatch and the log
src/load.ts     a battler from its text, run where the match is played
src/report.ts   what a log says, as text
src/cli.ts      pnpm match, pnpm inspect
src/web/        the page: paste a battler, play the match in the browser, watch the replay
examples/       a battler to start from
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
