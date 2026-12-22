// pnpm match [log.json] [map] [seed]: plays a battle royale of 16 bots, wanderer and camper alternating,
// prints how it ended, and writes the log when a path is given.

import { writeFileSync } from "node:fs";
import { BOTS } from "./bots.ts";
import { runMatch } from "./match.ts";

const [path, map = "map-1", seedText = "7"] = process.argv.slice(2);
const seed = Number(seedText);
if (!Number.isInteger(seed) || seed < 0) throw new Error(`a seed is a whole number, not "${seedText}"`);

const names = Array.from({ length: 16 }, (_, i) => (i % 2 === 0 ? "wanderer" : "camper"));
const log = await runMatch({ seed, map }, names.map((name) => ({ name: `bot/${name}`, create: BOTS[name]! })));
const end = log.events.at(-1);
if (end?.kind !== "End") throw new Error("the log has no End");
const json = JSON.stringify(log);
if (path) writeFileSync(path, json);

console.log(`${map}, seed ${seed}: ended at tick ${end.tick}`);
console.log(`ranking: ${end.ranking.join(" ")}`);
console.log(`log: ${log.events.length} events, ${Buffer.byteLength(json)} bytes${path ? `, written to ${path}` : ""}`);
