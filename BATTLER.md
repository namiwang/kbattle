# Writing a battler

A battler is one TypeScript file that plays one fighter in an arena.
This file is the contract every arena shares. What a game is, and what
you are told, see and answer in it, is in the arena's own file:

- [battle](src/arenas/battle/README.md): a top-down battle royale
- [dummy](src/arenas/dummy/README.md): pick a number nobody else picks

## The contract

```ts
export default function create(init: Init): (see: Observation) => Action
```

`Init` always holds `id` (a0, a1, …) and `random()`, a number in
[0, 1) seeded per match and fighter. An `Action` may always carry
`note`, up to 200 characters, kept in the log for you to read. The rest
of the three types is the arena's.

- `create` is called once per fighter; what it returns is called at
  every decision of that fighter. Remember in the closure.
- One file. No imports. TypeScript that erases to JavaScript: no enums,
  no namespaces.
- Your code finds no clock, no network and no `Math.random`. For
  random numbers use `init.random`. The same match plays the same
  twice.
- If you throw, or answer something that is not an Action, that
  decision fails; the arena says what your fighter does then.
- Keep what you remember inside `create`. A decision should take well
  under a millisecond. One that takes 2 s ends the whole match, with
  the name of the fighter that did not answer.

## The loop

```sh
pnpm install                        # once
pnpm match my.ts                    # my.ts as a0 among bots, battle's first map, seed 0
pnpm match my.ts*2 bot/camper*6     # or name the whole field
pnpm match my.ts --seeds 20         # seeds 0 to 19 on every map: a line per battler, and your worst matches
pnpm match my.ts --map map-2 --seed 7 --log out.json
pnpm inspect out.json a0 --from 200 --to 400
pnpm match my.ts --arena dummy      # another arena; battle is the default
```

`match` prints the ranking and, per fighter, its failed decisions and
the arena's numbers; under the table, the first error of a battler that
failed. `inspect` prints one fighter, yours or any other, decision by
decision. `--from` and `--to` are ticks. Write notes: they are how you
find out why you lost.

Twenty seeds are noisy: half a place of difference means nothing. A
series is cheap, `--seeds 250` takes some 20 s. Matches run on your own
machine, in the command's own process; nothing is sent anywhere.

To watch a match, run `pnpm dev`, open the page and drop in the log, or
paste the battler: the page plays matches too, in the browser.
