// The text the commands print, from two small matches: two wanderers, a camper, and a battler that throws once it is hurt.

import { expect, it } from "vitest";
import { BOTS } from "../src/arenas/battle/bots.ts";
import { getArena } from "../src/arenas.ts";
import { runMatch } from "../src/match.ts";
import { inspectText, matchText, seriesText } from "../src/report.ts";

const play = (seed: number) =>
  runMatch("battle", { seed, map: "map-2" }, [
    { name: "bot/wanderer", create: BOTS.wanderer! },
    { name: "bot/camper", create: BOTS.camper! },
    { name: "bot/wanderer", create: BOTS.wanderer! },
    { name: "faulty.ts", create: () => (see: { self: { hp: number } }) => { if (see.self.hp < 100) throw new Error("ouch"); return { move: "forward", turn: "face_target", fire: true, note: "on my way" }; } }, // prettier-ignore
  ]);

it("one match: the ranking with kills, damage, failed decisions and how each fighter ended", async () => {
  expect(matchText(await play(4))).toMatchInlineSnapshot(`
    "battle, map-2, seed 4: ended at tick 2124
    #  id  battler       failed  kills  dealt  taken  end
    1  a1  bot/camper         0      2    200     60  alive, 40 hp
    2  a3  faulty.ts         27      0      0    100  killed by a1 at 106.2 s
    3  a0  bot/wanderer       0      1    160    100  killed by a1 at 61.8 s
    4  a2  bot/wanderer       0      0      0    100  killed by a0 at 15.4 s
    faulty.ts first failed as a3 at tick 1860, battle, map-2, seed 4: ouch"
  `);
});

it("many matches: a line per battler, best mean place first, and the worst matches of the battler in question", async () => {
  expect(seriesText([await play(4), await play(5)], "faulty.ts")).toMatchInlineSnapshot(`
    "2 matches
    battler       fighters  mean place  wins  failed  kills  dealt   taken
    bot/camper           2  1.00           2       0  1.50   130.00  50.00
    faulty.ts            2  3.00           0      36  0.00   0.00    100.00
    bot/wanderer         4  3.00           0       0  0.75   110.00  100.00
    worst for faulty.ts:
      place 4 as a3, killed by a2 at 5.3 s: --map map-2 --seed 5
      place 2 as a3, killed by a1 at 106.2 s: --map map-2 --seed 4
    faulty.ts first failed as a3 at tick 1860, battle, map-2, seed 4: ouch"
  `);
});

it("one fighter, decision by decision: what happened since, what it saw, what it did, a failed decision, its death", async () => {
  const log = await play(4);
  expect(inspectText(log, "a2", 280, 320)).toMatchInlineSnapshot(`
    "a2, bot/wanderer, in battle, map-2, seed 4
    tick 280 (14.0 s): hp 60 at (54.21, 41.52) facing 117.4, 0 kills
      since: hit by a0
      hears: shot at 22° mid; shot at -80° mid
      incoming from: -80°
      does: forward, turn left, hold fire
    tick 290 (14.5 s): hp 40 at (55.17, 42.38) facing 27.4, 0 kills
      since: hit by a0
      sees: a0 at 10° 33 m moving
      hears: shot at 116° mid; shot at 10° mid
      incoming from: 10°
      does: forward, turn face_target, fire
    tick 300 (15.0 s): hp 20 at (57.16, 43.91) facing 37.7, 0 kills
      since: hit by a0
      sees: a0 at 0° 28 m moving
      hears: shot at 111° mid; shot at 0° mid
      incoming from: 0°, 0°, 0°
      does: forward, turn face_target, fire
    tick 309 (15.4 s): hit by a0: dead"
  `);
  const failed = log.events.find((e) => e.kind === "Decision" && e.agent === "a3" && e.error !== undefined)!.tick;
  expect(inspectText(log, "a3", failed - 10, failed)).toMatchInlineSnapshot(`
    "a3, faulty.ts, in battle, map-2, seed 4
    tick 1850 (92.5 s): hp 100 at (0.69, 99.43) facing 152.4, 0 kills
      hears: shot at 157° far
      incoming from: 156°
      does: forward, turn face_target, fire  note: on my way
    tick 1860 (93.0 s): hp 80 at (0.69, 99.43) facing 152.4, 0 kills
      since: hit by a1
      hears: shot at 155° far
      incoming from: 154°
      FAILED: ouch"
  `);
  expect(() => inspectText(log, "a9")).toThrow('no fighter "a9": the log has a0 to a3');
});

it("an arena with no texts of its own: its numbers in the tables, a fighter's decisions as they were logged", async () => {
  const { dice, stubborn } = getArena("dummy").bots;
  const log = await runMatch("dummy", { seed: 2 }, [{ name: "bot/dice", create: dice! }, { name: "bot/stubborn", create: stubborn! }, { name: "bot/dice", create: dice! }]);
  expect(matchText(log)).toMatchInlineSnapshot(`
    "dummy, seed 2: ended at tick 20
    #  id  battler       failed  score
    1  a0  bot/dice           0     28
    2  a1  bot/stubborn       0     28
    3  a2  bot/dice           0     14"
  `);
  expect(seriesText([log], "bot/stubborn")).toMatchInlineSnapshot(`
    "1 matches
    battler       fighters  mean place  wins  failed  score
    bot/dice             2  2.00           1       0  21.00
    bot/stubborn         1  2.00           0       0  28.00
    worst for bot/stubborn:
      place 2 as a1: --seed 2"
  `);
  expect(inspectText(log, "a1", 0, 1)).toMatchInlineSnapshot(`
    "a1, bot/stubborn, in dummy, seed 2
    tick 0: sees {"round":1,"scores":{"a0":0,"a1":0,"a2":0},"last":{}}
      does: {"pick":4}
    tick 1: sees {"round":2,"scores":{"a0":0,"a1":4,"a2":0},"last":{"a0":1,"a1":4,"a2":1}}
      does: {"pick":4}"
  `);
});
