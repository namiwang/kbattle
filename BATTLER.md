# Writing a battler

A battler is one TypeScript file that plays one fighter in a top-down
battle royale. This file is all you need to write one.

## The game

A 100 × 100 m map with polygon obstacles. Up to 16 fighters spawn
around the edge with 100 HP and one gun. The last one alive wins; after
5 minutes the ranking is survival, then kills, then HP.

- x runs right, y down. Facings are degrees, 0° is +x, clockwise.
- A tick is 50 ms. You decide every 10 ticks, twice a second, and your
  action holds until your next one.
- You walk 5 m/s and turn 180°/s. Obstacles block movement, bullets and
  sight.
- The gun fires once every 0.5 s the way you face. A bullet flies
  60 m/s, strays up to 3° and costs 20 HP: lead a moving target.
- You see enemies within 45° of your facing and 60 m, in line of sight.
- You hear, through walls, shots within 80 m and footsteps within 15 m.
- You feel bullets that hit you or pass within 2 m.

## The contract

```ts
export default function create(init: Init): (see: Observation) => Action

type Vec2 = { x: number; y: number };

type Init = {
  id: string;                                     // a0, a1, …
  map: { width: number; height: number; obstacles: Vec2[][] };  // each obstacle a polygon
  random(): number;                               // in [0, 1), seeded per match and fighter
};

type Observation = {
  self: { pos: Vec2; facing: number; hp: number; kills: number; secondsLeft: number };
  // Bearings are degrees from your facing, + to your right.
  visible: { id: string; bearing: number; dist: number; moving: boolean }[];         // nearest first
  heard: { kind: "shot" | "steps"; bearing: number; dist: "near" | "mid" | "far" }[]; // under 20 m, under 45 m, beyond
  incoming: { bearing: number }[];                // who shot the bullets you felt
};

type Action = {
  move: "forward" | "back" | "left" | "right" | "stop";   // relative to your facing, which it does not change
  turn: "left" | "right" | "none" | "face_target";        // face_target follows the nearest enemy in sight
  fire: boolean;
  note?: string;                                  // up to 200 characters, kept in the log for you to read
};
```

- `create` is called once per fighter; what it returns is called at
  every decision until the fighter dies. Remember in the closure.
- An observation covers the 10 ticks since the last one.
- One file. No imports. TypeScript that erases to JavaScript: no enums,
  no namespaces.
- Your code runs alone in a sandbox: no network, no files, no clock,
  no `Math.random`. For random numbers use `init.random`. The same
  match plays the same twice.
- If you throw, or answer something that is not an Action, your fighter
  keeps doing what it was doing.
- Keep what you remember inside `create`. A decision should take well
  under a millisecond: a fighter has 2 s of CPU for a whole match, and
  on your own machine a match that has not ended in 60 s is given up.

`src/bots.ts` holds two battlers to read and to beat: `wanderer` roams
and shoots what it sees, `camper` holds a corner and moves when hit.

## The loop

```sh
pnpm install                        # once
pnpm match my.ts                    # my.ts as a0 among 15 bots, map-1, seed 0
pnpm match my.ts*2 bot/camper*6     # or name the whole field, 2 to 16 fighters
pnpm match my.ts --seeds 20         # seeds 0 to 19 on both maps: a line per battler, and your worst matches
pnpm match my.ts --map map-2 --seed 7 --log out.json
pnpm inspect out.json a0 --from 200 --to 400
```

`match` prints the ranking and, per fighter, kills, damage dealt and
taken, failed decisions and who killed it. `inspect` prints one
fighter decision by decision: what happened to it since the last one,
what it saw, what it did, its note. Write notes: they are how you find
out why you lost.

`examples/first.ts` is a battler to start from. To watch a match, run
`pnpm dev`, open the page and drop in the log.
