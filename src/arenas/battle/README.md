# battle

A top-down battle royale. The contract every battler keeps is in
[BATTLER.md](../../../BATTLER.md); this is what battle adds to it.

## The game

A 100 × 100 m map with polygon obstacles. Up to 16 fighters spawn
around the edge with 100 HP and one gun. The last one alive wins; after
5 minutes the ranking is survival, then kills, then HP.

- x runs right, y down. Facings are degrees, 0° is +x, clockwise.
- A tick is 50 ms. You decide every 10 ticks, twice a second, and your
  action holds until your next one. In a tick everyone turns, then
  moves, then fires.
- A fighter is a circle of radius 0.5 m, and spawns facing the middle
  of the map. Its neighbours can be as near as 9 m.
- You walk 5 m/s. Obstacles and the map's edge block movement, bullets
  and sight; walking into one you slide along it, or stop. Fighters do
  not block each other.
- You turn 180°/s: `left` or `right` held for one decision is 90°, no
  less. `face_target` is the only fine aim: it picks the nearest enemy
  you see as the action lands and turns toward where it stands, 9° a
  tick, for as long as it is within 60 m in line of sight. It does not
  lead. With nobody in sight it does nothing.
- The gun fires once every 0.5 s, the way you face after that tick's
  turn. A bullet flies 60 m/s, strays up to 3° either side and costs
  20 HP.
- You see enemies within 45° of your facing and 60 m, in line of sight.
- You hear, through walls, others' shots of the last 10 ticks within
  80 m, and within 15 m the steps of those who moved in the last tick.
  Who stands still is silent.
- You feel bullets that hit you or pass within 2 m: one entry per
  bullet, hits first, each the bearing of where its shooter stands.
- Ranking: the living by kills, then HP; then the dead, the later death
  first, then kills.

## What you are told, see and answer

```ts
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

- You decide until your fighter dies. An observation covers the 10
  ticks since the last one. Bearings are whole degrees and `dist` whole
  meters.
- If a decision fails, your fighter keeps doing what it was doing.
- Maps: `map-1`, `map-2`. 2 to 16 fighters.

`bots.ts` beside this file holds two battlers to read and to beat:
`wanderer` roams and shoots what it sees, `camper` holds a corner of the
map and moves when hit. Both aim with `face_target`.
`examples/battle.ts` is a battler to start from.

`pnpm match` adds kills, damage dealt and taken and who killed whom to
its tables. `pnpm inspect` tells, decision by decision, what happened
to the fighter since the last one, what it saw, what it did, its note.
