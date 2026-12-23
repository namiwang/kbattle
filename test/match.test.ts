// The match loop: the two reference bot matches of battle, battlers that fail, and a match of the other arena.

import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import type { Create } from "../src/arena.ts";
import { BOTS } from "../src/arenas/battle/bots.ts";
import { runMatch, type Battler, type MatchLog } from "../src/match.ts";

const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");
const bots = (names: string[]): Battler[] => names.map((name) => ({ name: `bot/${name}`, create: BOTS[name]! }));
/** [tick, agents, bullets] of every Tick event, one per line: the hashes below were pinned when models still played (0ac8a95). */
const tickLines = (log: MatchLog) => log.events.flatMap((e) => (e.kind === "Tick" ? [JSON.stringify([e.tick, e.snapshot.agents, e.snapshot.bullets])] : [])).join("\n");

it("reference match A: map-1, seed 7, 16 bots, wanderer and camper alternating", async () => {
  const log = await runMatch("battle", { seed: 7, map: "map-1" }, bots(Array.from({ length: 16 }, (_, i) => (i % 2 === 0 ? "wanderer" : "camper"))));
  expect(sha256(tickLines(log))).toBe("b741e8f1fb4ff19ab447623f9339853fa5739d3318169c65be02187cd9d25735");
  expect(log.events.at(-1)).toEqual({ kind: "End", tick: 1168, ranking: "a9 a1 a4 a15 a12 a3 a14 a13 a10 a8 a0 a6 a2 a11 a5 a7".split(" ") });
  expect(sha256(JSON.stringify(log))).toBe("6e1b3953712c4b7de6f0afdc55ff8d2c0a1d699ba219cf2f53295063a46919eb");
});

it("reference match B: map-2, seed 3, 8 wanderers", async () => {
  const log = await runMatch("battle", { seed: 3, map: "map-2" }, bots(Array.from({ length: 8 }, () => "wanderer")));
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
  const play = () => runMatch("battle", { seed: 1, map: "map-1" }, Object.entries(scripts).map(([name, create]) => ({ name, create })));
  const log = await play();
  expect(log.battlers).toEqual(["throws", "nonsense", "notes", "stillborn", "late"]);
  const at = (tick: number) => log.events.flatMap((e) => (e.kind === "Decision" && e.tick === tick ? [[e.agent, e.error ?? e.action]] : []));
  expect(at(0)).toEqual([["a0", forward], ["a1", "not an action"], ["a2", { ...forward, note: "a2 hp 100 4 0.742" }], ["a3", "no start"], ["a4", forward]]); // prettier-ignore
  expect(at(10)[0]).toEqual(["a0", "boom"]);
  expect(at(20)[0]).toEqual(["a0", forward]);
  // a0 walked through its failed decision; a1 and a3 never moved.
  const where = (tick: number): Record<string, [number, number]> => Object.fromEntries(log.events.flatMap((e) => (e.kind === "Tick" && e.tick === tick ? e.snapshot.agents.map(([id, x, y]: [string, number, number]) => [id, [x, y]]) : [])));
  expect(Math.hypot(where(20).a0![0] - where(10).a0![0], where(20).a0![1] - where(10).a0![1])).toBeCloseTo(2.5, 1);
  expect([where(20).a1, where(20).a3]).toEqual([where(0).a1, where(0).a3]);
  expect(JSON.stringify(await play())).toBe(JSON.stringify(log));
});

it("a match takes an arena there is, as many battlers as it takes, and a map of its", async () => {
  await expect(runMatch("battle", { seed: 1, map: "map-1" }, bots(["wanderer"]))).rejects.toThrow("2 to 16");
  await expect(runMatch("battle", { seed: 1, map: "nowhere" }, bots(["wanderer", "camper"]))).rejects.toThrow('no map "nowhere" in battle');
  await expect(runMatch("battle", { seed: 1 }, bots(["wanderer", "camper"]))).rejects.toThrow("no map");
  await expect(runMatch("dummy", { seed: 1, map: "map-1" }, bots(["wanderer", "camper"]))).rejects.toThrow("dummy has no maps");
  await expect(runMatch("chess", { seed: 1 }, bots(["wanderer", "camper"]))).rejects.toThrow('no arena "chess": there are battle, dummy');
});

it("dummy, the second arena, plays through the same loop: its own start, observations, actions and ranking", async () => {
  const told: unknown[] = [];
  const battlers: Battler[] = [
    { name: "five", create: (init) => (told.push(init.fighters, init.rounds), () => ({ pick: 5, note: "high" })) },
    { name: "four", create: () => () => ({ pick: 4 }) },
    { name: "twin", create: () => () => ({ pick: 4 }) },
    { name: "lost", create: () => (see) => (see.round === 1 ? { pick: 2 } : { pick: 9 }) },
  ];
  const log = await runMatch("dummy", { seed: 1 }, battlers);
  expect(told).toEqual([["a0", "a1", "a2", "a3"], 20]);
  expect(log.events.filter((e) => e.kind === "Tick").length).toBe(21);
  expect(log.events.find((e) => e.kind === "Decision" && e.agent === "a3" && e.tick === 1)).toEqual({ kind: "Decision", tick: 1, agent: "a3", observation: { round: 2, scores: { a0: 5, a1: 0, a2: 0, a3: 0 }, last: { a0: 5, a1: 4, a2: 4, a3: 2 } }, error: "not an action" });
  expect(log.events.at(-2)).toEqual({ kind: "Tick", tick: 20, snapshot: { picks: { a0: 5, a1: 4, a2: 4 }, scores: { a0: 100, a1: 0, a2: 0, a3: 0 } } });
  expect(log.events.at(-1)).toEqual({ kind: "End", tick: 20, ranking: ["a0", "a1", "a2", "a3"] });
});
