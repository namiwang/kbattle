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

### 2. One runner: a Worker
Every match with outside code runs in one place, the same on the
author's machine and online: a Cloudflare Worker (`src/worker.ts`),
local under `wrangler dev` (workerd), which `pnpm match` starts by
itself. `POST /match` takes a config and battlers, each a bot's name or
source text, and returns the log.

The sim and the bots run in the Worker. Each outside battler runs in
its own Dynamic Worker, an isolate loaded from its text:
- no network (`globalOutbound: null`), nothing in `env`;
- a CPU limit for the whole match (`limits.cpuMs`); a fighter that
  spends it stands as it is and is asked nothing more;
- a wrapper module takes `Math.random` and `Date` away, hands the
  battler `init.random`, and returns an RPC object whose `decide` the
  match calls, so the fighter's memory stays in one isolate;
- loaded by the hash of its text, so the same battler is one Dynamic
  Worker however many matches it plays.

Types are stripped in the Worker by sucrase.

Found, under local workerd (wrangler 4.176): an RPC object pins its
isolate (three fighters, 1,000 calls each, counts intact, 127 ms in
all); `globalOutbound: null` stops `fetch`; `limits.cpuMs` is not
enforced, and a battler that loops forever stalls the whole process. So
on a local machine it is `pnpm match` that gives up on a match, from
outside; the CPU limit is first seen working at step 6.

Checks:
- [x] The spike: Dynamic Workers behind RPC objects keep their counts apart and intact.
- [x] A bot match through the Worker gives the log pinned in step 1.
- [x] A battler that fetches, reads the clock or calls `Math.random` finds none of them; one that throws fails that decision.
- [x] Text with no default export, with an import, or that does not compile is refused before tick 0, with the reason.
- [x] A battler that loops forever: `pnpm match` gives up after 60 s and says so (by hand).
- [ ] Deployed, the CPU limit stops that fighter alone (step 6).

### 3. The author's loop
`src/cli.ts`: `pnpm match` and `pnpm inspect` as BATTLER.md describes
them, over the Worker.
- [x] Tests of the text each command prints.
- [x] A coding agent in a fresh checkout, told only "read BATTLER.md and write a battler that wins" and kept away from `src`, ended at mean place 5.17 over 20 seeds on both maps (`camper` 8.68, `wanderer` 8.76) in 34 command runs. What it had to find by experiment is now in BATTLER.md (the body's radius, the order within a tick, the 90° turn, what `face_target` does, what `incoming` and `heard` hold, the ranking), and `match` prints a battler's first error.
- Asked for and not built: a spread of places per battler, per-shot outcomes in `inspect`, a text map of a tick, an A/B of two battlers on the same seeds, a type check of the file.

### 4. The page
The first page plus two things: paste or drop a battler, open a log.
The page runs nothing: it posts to the runner and plays the log that
comes back. `pnpm dev` is Vite with the runner behind `/match`.
- [x] Under `pnpm dev` the page is served, `/match` plays a pasted battler and refuses a broken one with the reason (by request, not by eye).
- [ ] By hand in a browser: the page opens on a bot match, playing; paste a battler, run, select its fighter, scrub, read its notes; drop a log from `pnpm match --log`.

## Next

### 5. Finer control
A decision on every tick, a turn by an angle. Decided from the matches
of step 3's battlers; the bots and BATTLER.md follow.

### 6. Online
`wrangler deploy`: the Worker and the page as its static assets. Then
paste to submit, and a ladder. Decided first: where battlers and logs
are kept, what keeps the ladder from flooding.

## Open

- Dynamic Workers need the Workers Paid plan ($5 a month) once
  deployed; local runs cost nothing. Past 1,000 a month, each distinct
  battler text costs $0.002 per day it is played.
- A battler is loaded by the hash of its text, so its isolate, and
  whatever it keeps outside `create`, can outlive a match. A fresh
  isolate per match would cost $0.002 per fighter.
- Battlers in one match run in separate isolates but nothing stops two
  of one author from being written to cooperate.

## Not now

More arenas, other languages, battlers of several files, teams,
accounts.
