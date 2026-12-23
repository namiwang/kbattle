// pnpm match and pnpm inspect: see BATTLER.md. A match is played in this process, battlers and all.

import { readFileSync, writeFileSync } from "node:fs";
import { basename } from "node:path";
import { parseArgs } from "node:util";
import { Worker } from "node:worker_threads";
import { ARENAS } from "./arenas.ts";
import { ANSWER_MS, field, type Entry } from "./load.ts";
import { runMatch, type MatchLog } from "./match.ts";
import { inspectText, matchText, seriesText } from "./report.ts";

const fail = (message: string): never => {
  console.error(message);
  process.exit(1);
};

const [command, ...rest] = process.argv.slice(2);
if (command === "match") await match(rest);
else if (command === "inspect") inspect(rest);
else fail("pnpm match [battler…] [--arena a] [--map m] [--seed n] [--seeds n] [--log file]\npnpm inspect <log> <fighter> [--from tick] [--to tick]");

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
    options: { arena: { type: "string" }, map: { type: "string" }, seed: { type: "string" }, seeds: { type: "string" }, log: { type: "string" } },
  });
  const whole = (text: string | undefined, name: string): number | undefined => {
    if (text !== undefined && !/^\d+$/.test(text)) fail(`--${name} is a whole number, not "${text}"`);
    return text === undefined ? undefined : Number(text);
  };
  const seeds = whole(values.seeds, "seeds");
  if (seeds !== undefined && (values.seed !== undefined || values.log !== undefined)) fail("--seeds goes without --seed and --log");
  const name = values.arena ?? "battle";
  if (!Object.hasOwn(ARENAS, name)) fail(`no arena "${name}": there are ${Object.keys(ARENAS).join(", ")}`);
  const arena = ARENAS[name]!;
  const [min, max] = arena.fighters;
  if (values.map !== undefined && !arena.maps.includes(values.map)) fail(arena.maps.length === 0 ? `${name} has no maps` : `no map "${values.map}" in ${name}: there are ${arena.maps.join(", ")}`);

  // The field: each name once, or `name*n`. One battler alone is fielded among the arena's bots, as many as it takes.
  let battlers: Entry[] = positionals.flatMap((spec) => {
    const [, name, count] = /^(.*?)(?:\*(\d+))?$/.exec(spec)!;
    let source: string | undefined;
    try {
      source = name!.startsWith("bot/") ? undefined : readFileSync(name!, "utf8");
    } catch {
      fail(`cannot read "${name}"`);
    }
    return Array.from({ length: Number(count ?? 1) }, () => ({ name: name!.startsWith("bot/") ? name! : basename(name!), ...(source !== undefined && { source }) }));
  });
  const bots = Object.keys(arena.bots);
  if (positionals.length <= 1) battlers = [...battlers, ...Array.from({ length: Math.max(0, max - battlers.length) }, (_, i) => ({ name: `bot/${bots[i % bots.length]}` }))];
  if (battlers.length < min || battlers.length > max) fail(`a match of ${name} takes ${min} to ${max} fighters, not ${battlers.length}`);
  const focus = battlers.find((b) => b.source !== undefined)?.name;

  let fielded;
  try {
    fielded = await field(name, battlers, watchdog(battlers.map((b) => b.name)));
  } catch (error) {
    return fail(String(error instanceof Error ? error.message : error));
  }
  const play = (map: string | undefined, seed: number): Promise<MatchLog> => runMatch(name, { seed, ...(map !== undefined && { map }) }, fielded);
  try {
    if (seeds === undefined) {
      const log = await play(values.map ?? arena.maps[0], whole(values.seed, "seed") ?? 0);
      if (values.log) writeFileSync(values.log, JSON.stringify(log));
      console.log(matchText(log) + (values.log ? `\nlog written to ${values.log}` : ""));
    } else {
      const logs: MatchLog[] = [];
      for (const map of values.map ? [values.map] : arena.maps.length > 0 ? arena.maps : [undefined]) for (let seed = 0; seed < seeds; seed++) logs.push(await play(map, seed));
      console.log(seriesText(logs, focus));
    }
  } catch (error) {
    console.error(String(error instanceof Error ? error.message : error));
    process.exitCode = 1;
  }
}

/**
 * Hears which fighter is being asked, and ends this process when one answer takes longer than ANSWER_MS:
 * a battler's loop holds this thread, so the watch is kept from another.
 */
function watchdog(names: string[]): (id: string | null) => void {
  const beat = new Int32Array(new SharedArrayBuffer(8)); // [answers asked for, the fighter being asked or -1]
  beat[1] = -1;
  const watch = `const { workerData: { beat, names, ms } } = require("node:worker_threads");
    let seen = -1, since = 0;
    setInterval(() => {
      const [n, who] = beat;
      if (who < 0 || n !== seen) return void ((seen = n), (since = Date.now()));
      if (Date.now() - since < ms) return;
      require("node:fs").writeSync(2, "a" + who + " (" + names[who] + ") has not answered in " + ms / 1000 + " s: does it loop forever?\\n");
      process.kill(process.pid, "SIGKILL");
    }, 100);`;
  new Worker(watch, { eval: true, workerData: { beat, names, ms: ANSWER_MS } }).unref();
  return (id) => {
    beat[0]!++;
    beat[1] = id === null ? -1 : Number(id.slice(1));
  };
}
