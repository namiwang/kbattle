// The text the commands print, from two small matches: two wanderers, a camper, and a battler that throws once it is hurt.

import { expect, it } from "vitest";
import { BOTS } from "../src/bots.ts";
import { runMatch } from "../src/match.ts";
import { inspectText, matchText, seriesText } from "../src/report.ts";

const play = (seed: number) =>
  runMatch({ seed, map: "map-2" }, [
    { name: "bot/wanderer", create: BOTS.wanderer! },
    { name: "bot/camper", create: BOTS.camper! },
    { name: "bot/wanderer", create: BOTS.wanderer! },
    { name: "faulty.ts", create: () => (see) => { if (see.self.hp < 100) throw new Error("ouch"); return { move: "forward", turn: "face_target", fire: true, note: "on my way" }; } }, // prettier-ignore
  ]);

it("one match: the ranking with kills, damage, failed decisions and how each fighter ended", async () => {
  expect(matchText(await play(4))).toMatchInlineSnapshot(`
    "map-2, seed 4: ended at 106.2 s
    #  id  battler       kills  dealt  taken  failed  end
    1  a1  bot/camper        2    200     60       0  alive, 40 hp
    2  a3  faulty.ts         0      0    100      27  killed by a1 at 106.2 s
    3  a0  bot/wanderer      1    160    100       0  killed by a1 at 61.8 s
    4  a2  bot/wanderer      0      0    100       0  killed by a0 at 15.4 s
    faulty.ts first failed as a3 at tick 1860, map-2, seed 4: ouch"
  `);
});

it("many matches: a line per battler, best mean place first, and the worst matches of the battler in question", async () => {
  expect(seriesText([await play(4), await play(5)], "faulty.ts")).toMatchInlineSnapshot(`
    "2 matches
    battler       fighters  mean place  wins  kills  dealt  taken  failed
    bot/camper           2  1.00           2  1.50     130     50       0
    faulty.ts            2  3.00           0  0.00       0    100      36
    bot/wanderer         4  3.00           0  0.75     110    100       0
    worst for faulty.ts:
      place 4 as a3, killed by a2 at 5.3 s: --map map-2 --seed 5
      place 2 as a3, killed by a1 at 106.2 s: --map map-2 --seed 4
    faulty.ts first failed as a3 at tick 1860, map-2, seed 4: ouch"
  `);
});

it("one fighter, decision by decision: what happened since, what it saw, what it did, a failed decision, its death", async () => {
  const log = await play(4);
  expect(inspectText(log, "a2", 280, 320)).toMatchInlineSnapshot(`
    "a2, bot/wanderer, in map-2, seed 4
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
    "a3, faulty.ts, in map-2, seed 4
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
