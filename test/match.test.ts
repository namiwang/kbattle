// The match loop: the two reference bot matches, then battlers that fail.

import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { BOTS } from "../src/bots.ts";
import { runMatch, type Battler, type MatchLog } from "../src/match.ts";
import type { Create } from "../src/sim/types.ts";

const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");
const bots = (names: string[]): Battler[] => names.map((name) => ({ name: `bot/${name}`, create: BOTS[name]! }));
/** [tick, agents, bullets] of every Tick event, one per line: the hashes below were pinned when models still played (0ac8a95). */
const tickLines = (log: MatchLog) => log.events.flatMap((e) => (e.kind === "Tick" ? [JSON.stringify([e.tick, e.snapshot.agents, e.snapshot.bullets])] : [])).join("\n");

it("reference match A: map-1, seed 7, 16 bots, wanderer and camper alternating", async () => {
  const log = await runMatch({ seed: 7, map: "map-1" }, bots(Array.from({ length: 16 }, (_, i) => (i % 2 === 0 ? "wanderer" : "camper"))));
  expect(sha256(tickLines(log))).toBe("b741e8f1fb4ff19ab447623f9339853fa5739d3318169c65be02187cd9d25735");
  expect(log.events.at(-1)).toEqual({ kind: "End", tick: 1168, ranking: "a9 a1 a4 a15 a12 a3 a14 a13 a10 a8 a0 a6 a2 a11 a5 a7".split(" ") });
  expect(sha256(JSON.stringify(log))).toBe("ffc704656597443c3b93bf1543cb9d7f181ea44fa20da4adf718a5326faeac6f");
});

it("reference match B: map-2, seed 3, 8 wanderers", async () => {
  const log = await runMatch({ seed: 3, map: "map-2" }, bots(Array.from({ length: 8 }, () => "wanderer")));
  expect(sha256(tickLines(log))).toBe("bbf68a71c18d8c7d910fccf852c9b967509a7d3d5d621e0439fc32f8b9a353ea");
  expect(log.events.at(-1)).toEqual({ kind: "End", tick: 538, ranking: "a5 a6 a3 a2 a0 a1 a4 a7".split(" ") });
});

it("a failed decision is logged and changes nothing; a note is kept; the same match gives the same log twice", async () => {
  const forward = { move: "forward", turn: "none", fire: false };
  const scripts: Record<string, Create> = {
    throws: () => { let n = 0; return () => { if (n++ === 1) throw new Error("boom"); return forward; }; }, // prettier-ignore
    nonsense: () => () => ({ move: "up" }),
    notes: (init) => (see) => ({ ...forward, note: `${init.id} hp ${see.self.hp} ${init.map.obstacles.length} ${init.random().toFixed(3)}` }),
    stillborn: () => { throw new Error("no start"); }, // prettier-ignore
    late: async () => async () => forward,
  };
  const play = () => runMatch({ seed: 1, map: "map-1" }, Object.entries(scripts).map(([name, create]) => ({ name, create })));
  const log = await play();
  expect(log.battlers).toEqual(["throws", "nonsense", "notes", "stillborn", "late"]);
  const at = (tick: number) => log.events.flatMap((e) => (e.kind === "Decision" && e.tick === tick ? [[e.agent, e.error ?? e.action]] : []));
  expect(at(0)).toEqual([["a0", forward], ["a1", "not an action"], ["a2", { ...forward, note: "a2 hp 100 4 0.742" }], ["a3", "no start"], ["a4", forward]]); // prettier-ignore
  expect(at(10)[0]).toEqual(["a0", "boom"]);
  expect(at(20)[0]).toEqual(["a0", forward]);
  // a0 walked through its failed decision; a1 and a3 never moved.
  const where = (tick: number): Record<string, [number, number]> => Object.fromEntries(log.events.flatMap((e) => (e.kind === "Tick" && e.tick === tick ? e.snapshot.agents.map(([id, x, y]) => [id, [x, y]]) : [])));
  expect(Math.hypot(where(20).a0![0] - where(10).a0![0], where(20).a0![1] - where(10).a0![1])).toBeCloseTo(2.5, 1);
  expect([where(20).a1, where(20).a3]).toEqual([where(0).a1, where(0).a3]);
  expect(JSON.stringify(await play())).toBe(JSON.stringify(log));
});

it("a match takes 2 to 16 battlers and a map there is", async () => {
  await expect(runMatch({ seed: 1, map: "map-1" }, bots(["wanderer"]))).rejects.toThrow("2 to 16");
  await expect(runMatch({ seed: 1, map: "nowhere" }, bots(["wanderer", "camper"]))).rejects.toThrow('no map "nowhere"');
});
