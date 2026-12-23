# abarena — plan

A step is done when its checks pass; `pnpm test` and `pnpm build` pass
at every commit. [BATTLER.md](BATTLER.md) is the contract: where the
code and it disagree, one of them is wrong.

Before: models played the fighters (0ac8a95 and earlier). Now code
does, and the code base shrinks to what that needs.

## Now

### 1. Battlers, and less of everything
- The first page (index.html, src/web) is committed as it is.
- Gone: `Model`, `Agent`, `Question`, planner, plan, prompt, real time,
  usage, probabilities; the `Arena` interface and `src/core`, since
  there is one game.
- `src/match.ts` is `runMatch(config, battlers)`, some 50 lines. It
  awaits each decision, so a battler may answer from elsewhere. The log
  is `{ config, battlers, events }` with Tick, Decision and End.
- The bots are battlers on BATTLER.md's contract and nothing else.
- Tests keep the sim's scenes and goldens; the loop's tests are written
  anew, a handful.

Checks:
- [x] The two reference bot matches give the same snapshot at every tick and the same ranking as at 0ac8a95; then the new log's hash is pinned.
- [x] A match with a battler that throws, one that answers nonsense and one that notes logs each as BATTLER.md says, and the same on a second run.
- [x] The page builds on the new loop; it is watched in a browser at step 4.
- [x] `src` and `test` together are under 1,500 lines (2,175 before): 1,463.

### 2. Matches run where the author is
No server and no sandbox: a playground has nobody to cheat. `src/load.ts`
makes a battler from its text (types stripped by sucrase, loaded as a
module) in Node for `pnpm match` and in a worker of the page for the
browser. It takes `Date`, `Math.random` and `fetch` out of the
battler's scope, which keeps a match the same twice and fences nothing.
A battler that loops holds its thread, so the watch is kept from
another: 2 s without an answer ends the match and names the fighter.

Before this the runner was a Cloudflare Worker with a Dynamic Worker
per battler (dec4a75 and before; it worked under local workerd). That
is where to look when matches must be played somewhere nobody can
cheat: a ladder.

Checks:
- [x] A battler from text plays, remembers, and draws the numbers a bot in its seat would.
- [x] It finds no clock, no network, no `Math.random`; a throw fails that decision.
- [x] Text with no default export, with an import, or that does not compile is refused before tick 0, with the reason.
- [x] A battler that loops forever, in a decision or at the top of its file: `pnpm match` ends after 2 s and names it (by hand).

### 3. The author's loop
`src/cli.ts`: `pnpm match` and `pnpm inspect` as BATTLER.md describes
them.
- [x] Tests of the text each command prints.
- [x] A coding agent in a fresh checkout, told only "read BATTLER.md and write a battler that wins" and kept away from `src`, ended at mean place 5.17 over 20 seeds on both maps (`camper` 8.68, `wanderer` 8.76) in 34 command runs. What it had to find by experiment is now in BATTLER.md (the body's radius, the order within a tick, the 90° turn, what `face_target` does, what `incoming` and `heard` hold, the ranking), and `match` prints a battler's first error.
- Asked for and not built: a spread of places per battler, per-shot outcomes in `inspect`, a text map of a tick, an A/B of two battlers on the same seeds, a type check of the file.

### 4. The page
The first page plus two things: paste or drop a battler, open a log.
The match is played in the browser, in a worker (`src/web/play.ts`);
`pnpm build` leaves the whole page in `dist/`, static files.
- [x] `pnpm build` bundles the page and its worker.
- [ ] By hand in a browser: the page opens on a bot match, playing; paste a battler, run, select its fighter, scrub, read its notes; paste one that loops and read who did not answer; drop a log from `pnpm match --log`.

## Next

### 5. Finer control
A decision on every tick, a turn by an angle. Decided from the matches
of step 3's battlers; the bots and BATTLER.md follow.

### 6. Online
`dist/` on any static host: a playground for whoever opens it, free to
run. A ladder comes after and is another thing: matches somebody else's
code cannot cheat in need a server-side sandbox (see step 2), a place
to keep battlers and logs, and something against flooding.

## Open

- What a battler keeps outside `create` is shared by its fighters and,
  in `pnpm match --seeds`, lasts from one match to the next.
- Nothing stops two fighters of one author from cooperating.
- A pasted battler runs as the page's own script. With no accounts and
  nothing stored but the pasted text, there is nothing for it to take.

## Not now

More arenas, other languages, battlers of several files, teams,
accounts.
