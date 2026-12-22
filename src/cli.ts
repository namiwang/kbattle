// pnpm match and pnpm inspect: see BATTLER.md. A match is played by the runner (src/worker.ts), started here
// under local workerd.

import { readFileSync, writeFileSync } from "node:fs";
import { basename } from "node:path";
import { parseArgs } from "node:util";
import type { MatchLog } from "./match.ts";
import { inspectText, matchText, seriesText } from "./report.ts";
import { MAPS } from "./sim/maps.ts";
import type { MatchRequest } from "./worker.ts";

const GIVE_UP_MS = 60_000; // local workerd has no CPU limit: a battler that loops forever is stopped from here

const fail = (message: string): never => {
  console.error(message);
  process.exit(1);
};

const [command, ...rest] = process.argv.slice(2);
if (command === "match") await match(rest);
else if (command === "inspect") inspect(rest);
else fail("pnpm match [battler…] [--map m] [--seed n] [--seeds n] [--log file]\npnpm inspect <log> <fighter> [--from tick] [--to tick]");

function inspect(args: string[]): void {
  const { values, positionals } = parseArgs({ args, allowPositionals: true, options: { from: { type: "string" }, to: { type: "string" } } });
  const [path, id] = positionals;
  if (!path || !id) fail("pnpm inspect <log> <fighter> [--from tick] [--to tick]");
  try {
    console.log(inspectText(JSON.parse(readFileSync(path!, "utf8")), id!, Number(values.from ?? 0), Number(values.to ?? Infinity)));
  } catch (error) {
    fail(String(error instanceof Error ? error.message : error));
  }
}

async function match(args: string[]): Promise<void> {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: { map: { type: "string" }, seed: { type: "string" }, seeds: { type: "string" }, log: { type: "string" } },
  });
  const whole = (text: string | undefined, name: string): number | undefined => {
    if (text !== undefined && !/^\d+$/.test(text)) fail(`--${name} is a whole number, not "${text}"`);
    return text === undefined ? undefined : Number(text);
  };
  const seeds = whole(values.seeds, "seeds");
  if (seeds !== undefined && (values.seed !== undefined || values.log !== undefined)) fail("--seeds goes without --seed and --log");
  if (values.map !== undefined && !Object.hasOwn(MAPS, values.map)) fail(`no map "${values.map}": there are ${Object.keys(MAPS).join(", ")}`);

  // The field: each name once, or `name*n`. One battler alone is fielded among bots, 16 fighters in all.
  let battlers: MatchRequest["battlers"] = positionals.flatMap((spec) => {
    const [, name, count] = /^(.*?)(?:\*(\d+))?$/.exec(spec)!;
    let source: string | undefined;
    try {
      source = name!.startsWith("bot/") ? undefined : readFileSync(name!, "utf8");
    } catch {
      fail(`cannot read "${name}"`);
    }
    return Array.from({ length: Number(count ?? 1) }, () => ({ name: name!.startsWith("bot/") ? name! : basename(name!), ...(source !== undefined && { source }) }));
  });
  const bots = (n: number) => Array.from({ length: n }, (_, i) => ({ name: i % 2 === 0 ? "bot/wanderer" : "bot/camper" }));
  if (positionals.length <= 1) battlers = [...battlers, ...bots(16 - battlers.length)];
  if (battlers.length < 2 || battlers.length > 16) fail(`a match takes 2 to 16 fighters, not ${battlers.length}`);
  const focus = battlers.find((b) => b.source !== undefined)?.name;

  const { unstable_startWorker } = await import("wrangler");
  const worker = await unstable_startWorker({ config: new URL("../wrangler.jsonc", import.meta.url).pathname, dev: { server: { port: 0 }, inspector: false, logLevel: "error" } });
  const play = async (map: string, seed: number): Promise<MatchLog> => {
    const request: MatchRequest = { config: { seed, map }, battlers };
    const gaveUp = new Promise<never>((_, no) => setTimeout(() => no(new Error(`${map}, seed ${seed} did not end in ${GIVE_UP_MS / 1000} s: a battler loops forever`)), GIVE_UP_MS).unref());
    const response = await Promise.race([worker.fetch("http://runner/match", { method: "POST", body: JSON.stringify(request) }), gaveUp]);
    const body = (await response.json()) as MatchLog & { error?: string };
    if (!response.ok) throw new Error(body.error ?? `the runner answered ${response.status}`);
    return body;
  };
  try {
    if (seeds === undefined) {
      const log = await play(values.map ?? "map-1", whole(values.seed, "seed") ?? 0);
      if (values.log) writeFileSync(values.log, JSON.stringify(log));
      console.log(matchText(log) + (values.log ? `\nlog written to ${values.log}` : ""));
    } else {
      const logs: MatchLog[] = [];
      for (const map of values.map ? [values.map] : Object.keys(MAPS)) for (let seed = 0; seed < seeds; seed++) logs.push(await play(map, seed));
      console.log(seriesText(logs, focus));
    }
  } catch (error) {
    console.error(String(error instanceof Error ? error.message : error));
    process.exitCode = 1;
  }
  // A runner stuck in a battler's loop cannot be disposed of.
  await Promise.race([worker.dispose(), new Promise((done) => setTimeout(done, 2_000).unref())]);
  process.exit();
}
