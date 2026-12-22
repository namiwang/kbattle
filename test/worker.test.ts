// The runner under local workerd: bots, a battler from text, hostile and broken ones.

import { createHash } from "node:crypto";
import { afterAll, beforeAll, expect, it } from "vitest";
import { unstable_startWorker } from "wrangler";
import type { MatchLog } from "../src/match.ts";
import { fighterRandom } from "../src/sim/numbers.ts";
import type { MatchRequest } from "../src/worker.ts";

let worker: Awaited<ReturnType<typeof unstable_startWorker>>;
beforeAll(async () => {
  worker = await unstable_startWorker({ config: "wrangler.jsonc", dev: { server: { port: 0 }, inspector: false, logLevel: "error" } });
}, 30_000);
afterAll(() => worker.dispose());

const play = async (battlers: MatchRequest["battlers"], config = { seed: 1, map: "map-1" }) => {
  const response = await worker.fetch("http://runner/match", { method: "POST", body: JSON.stringify({ config, battlers }) });
  return { status: response.status, body: (await response.json()) as MatchLog & { error?: string } };
};
const bots = (names: string[]) => names.map((name) => ({ name: `bot/${name}` }));
const decisions = (log: MatchLog, agent: string) => log.events.flatMap((e) => (e.kind === "Decision" && e.agent === agent ? [e] : []));

it("a bot match through the Worker gives the log pinned in match.test.ts", async () => {
  const { body } = await play(bots(Array.from({ length: 16 }, (_, i) => (i % 2 === 0 ? "wanderer" : "camper"))), { seed: 7, map: "map-1" });
  expect(createHash("sha256").update(JSON.stringify(body)).digest("hex")).toBe("ffc704656597443c3b93bf1543cb9d7f181ea44fa20da4adf718a5326faeac6f");
});

it("a TypeScript battler plays from its text, remembers in its closure, and draws the same numbers each time", async () => {
  const source = `
    import type { Nothing } from "./nowhere";
    type See = { self: { hp: number } };
    export default function create(init: { id: string; map: { obstacles: unknown[] }; random(): number }) {
      let n: number = 0;
      return (see: See) => ({ move: "forward" as const, turn: "right", fire: false, note: [init.id, ++n, see.self.hp, init.map.obstacles.length, init.random().toFixed(3)].join(" ") });
    }`;
  const field = [{ name: "mine.ts", source }, { name: "mine.ts", source }, ...bots(["camper", "camper"])];
  const { body: log } = await play(field);
  expect(log.battlers).toEqual(["mine.ts", "mine.ts", "bot/camper", "bot/camper"]);
  for (const [index, id] of ["a0", "a1"].entries()) {
    const random = fighterRandom(1, index); // the draws a bot in that seat would get
    expect(decisions(log, id).slice(0, 3).map((d) => d.action?.note)).toEqual([1, 2, 3].map((n) => `${id} ${n} 100 4 ${random().toFixed(3)}`));
  }
  expect(JSON.stringify((await play(field)).body)).toBe(JSON.stringify(log));
});

it("a battler has no network, no clock and no Math.random, and its throws are failed decisions", async () => {
  const source = `export default () => async (see) => {
    if (see.self.secondsLeft < 299.9) throw new Error("boom");
    let net = "fetched";
    try { await fetch("https://example.com"); } catch { net = "no fetch"; }
    return { move: "stop", turn: "none", fire: false, note: [net, typeof Date, typeof performance, typeof crypto, typeof Math.random].join(" ") };
  }`;
  const { body: log } = await play([{ name: "hostile", source }, ...bots(["camper"])]);
  const [first, second] = decisions(log, "a0");
  expect(first!.action?.note).toBe("no fetch undefined undefined undefined undefined");
  expect(second!.error).toBe("boom");
});

it("refuses before tick 0, with the reason: text that does not compile, imports, or exports no function; an unknown bot; a bad seed", async () => {
  const refused = async (battler: MatchRequest["battlers"][number], seed = 1) => {
    const { status, body } = await play([battler, ...bots(["camper"])], { seed, map: "map-1" });
    expect(status).toBe(400);
    return body.error;
  };
  expect(await refused({ name: "broken.ts", source: "export default function ( {" })).toMatch(/^broken\.ts: /);
  expect(await refused({ name: "imports.ts", source: `import fs from "node:fs"; export default () => () => fs;` })).toBe("imports.ts: a battler imports nothing but types");
  expect(await refused({ name: "none.ts", source: "export const create = 1;" })).toMatch(/^none\.ts: /);
  expect(await refused({ name: "seven.ts", source: "export default 7;" })).toBe("seven.ts: its default export is not a function");
  expect(await refused({ name: "bot/ghost" })).toMatch(/"bot\/ghost" is no bot/);
  expect(await refused({ name: "bot/camper" }, -1)).toBe("a seed is a whole number");
});
