// Battlers from their text, in this process: what plays, what is taken from them, what is refused.

import { expect, it } from "vitest";
import { field, type Entry } from "../src/load.ts";
import { runMatch, type MatchLog } from "../src/match.ts";
import { fighterRandom } from "../src/numbers.ts";

const play = async (battlers: Entry[], asking?: (id: string | null) => void) => runMatch("battle", { seed: 1, map: "map-1" }, await field("battle", battlers, asking));
const bots = (names: string[]) => names.map((name) => ({ name: `bot/${name}` }));
const decisions = (log: MatchLog, agent: string) => log.events.flatMap((e) => (e.kind === "Decision" && e.agent === agent ? [e] : []));

it("a TypeScript battler plays from its text, remembers in its closure, and draws the same numbers each time", async () => {
  const source = `
    import type { Nothing } from "./nowhere";
    type See = { self: { hp: number } };
    export default function create(init: { id: string; map: { obstacles: unknown[] }; random(): number }) {
      let n: number = 0;
      return (see: See) => ({ move: "forward" as const, turn: "right", fire: false, note: [init.id, ++n, see.self.hp, init.map.obstacles.length, init.random().toFixed(3)].join(" ") });
    }`;
  const entries = [{ name: "mine.ts", source }, { name: "mine.ts", source }, ...bots(["camper", "camper"])];
  const asked: (string | null)[] = [];
  const log = await play(entries, (id) => asked.push(id));
  expect(log.battlers).toEqual(["mine.ts", "mine.ts", "bot/camper", "bot/camper"]);
  for (const [index, id] of ["a0", "a1"].entries()) {
    const random = fighterRandom(1, index); // the draws a bot in that seat would get
    expect(decisions(log, id).slice(0, 3).map((d) => d.action?.note)).toEqual([1, 2, 3].map((n) => `${id} ${n} 100 4 ${random().toFixed(3)}`));
  }
  expect(JSON.stringify(await play(entries))).toBe(JSON.stringify(log));
  // Whoever watches for a loop hears of every run of a battler's code, and of no bot's.
  expect(new Set(asked)).toEqual(new Set(["a0", "a1", null]));
  expect(asked.filter((id) => id === "a0").length).toBe(decisions(log, "a0").length + 2); // its text, create, each decision
  expect(asked.at(-1)).toBe(null);
});

it("a battler finds no clock, no network and no Math.random; the rest of Math is there; its throws are failed decisions", async () => {
  const source = `export default () => (see) => {
    if (see.self.secondsLeft < 299.9) return { move: "stop", turn: "none", fire: false, note: String(Math.random()) };
    return { move: "stop", turn: "none", fire: false, note: [typeof Date, typeof performance, typeof crypto, typeof fetch, typeof Math.random, Math.max(1, 2)].join(" ") };
  }`;
  const [first, second] = decisions(await play([{ name: "hostile", source }, ...bots(["camper"])]), "a0");
  expect(first!.action?.note).toBe("undefined undefined undefined undefined undefined 2");
  expect(second!.error).toBe("Math.random is not a function");
  expect(typeof Math.random()).toBe("number"); // only in the battler's own scope
});

it("refuses before tick 0, with the reason: text that does not compile, imports, or exports no function; an unknown bot", async () => {
  const refused = (battler: Entry) => field("battle", [battler, ...bots(["camper"])]).then(() => "fielded", (error: Error) => error.message);
  expect(await refused({ name: "broken.ts", source: "export default function ( {" })).toMatch(/^broken\.ts: /);
  expect(await refused({ name: "imports.ts", source: `import fs from "node:fs"; export default () => () => fs;` })).toBe("imports.ts: a battler imports nothing but types");
  expect(await refused({ name: "none.ts", source: "export const create = 1;" })).toBe("none.ts: its default export is not a function");
  expect(await refused({ name: "seven.ts", source: "export default 7;" })).toBe("seven.ts: its default export is not a function");
  expect(await refused({ name: "bot/ghost" })).toBe('"bot/ghost" is no bot of battle: there are bot/wanderer, bot/camper');
  expect((await field("dummy", [{ name: "bot/dice" }, { name: "bot/stubborn" }])).length).toBe(2);
});
