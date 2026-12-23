// What a log says, as text: the table of one match, the table of many, and one fighter decision by decision.
// The arena adds its own numbers and its own way of telling a fighter's match.

import type { Stats } from "./arena.ts";
import { getArena } from "./arenas.ts";
import type { Event, MatchLog } from "./match.ts";

type Decision = Extract<Event, { kind: "Decision" }>;
export type Row = { id: string; battler: string; place: number; failed: number; stats: Stats };

const where = ({ arena, config }: MatchLog) => [arena, config.map, `seed ${config.seed}`].filter((part) => part !== undefined).join(", ");
const words = (stats: Stats) => Object.values(stats).filter((value) => typeof value === "string").map((value) => `, ${value}`).join(""); // prettier-ignore
const numbers = (stats: Stats | undefined) => Object.keys(stats ?? {}).filter((key) => typeof stats![key] === "number");

/** Lines of cells as a table: columns as wide as their widest cell, numbers to the right. */
function table(rows: (string | number)[][]): string {
  const width = rows[0]!.map((_, c) => Math.max(...rows.map((row) => String(row[c]).length)));
  const cell = (value: string | number, c: number) => (typeof value === "number" ? String(value).padStart(width[c]!) : value.padEnd(width[c]!));
  return rows.map((row) => row.map(cell).join("  ").trimEnd()).join("\n");
}

/** One row per fighter, best first. */
export function rows(log: MatchLog): Row[] {
  const end = log.events.at(-1);
  if (end?.kind !== "End") throw new Error("the log has no End");
  const stats = getArena(log.arena).stats?.(log) ?? {};
  const failed = (id: string) => log.events.filter((e) => e.kind === "Decision" && e.agent === id && e.error !== undefined).length;
  return end.ranking.map((id, i) => ({ id, battler: log.battlers[Number(id.slice(1))]!, place: i + 1, failed: failed(id), stats: stats[id] ?? {} }));
}

/** The first failed decision of each battler that has one, a line each: a battler that crashes must not pass for a weak one. */
function failures(logs: MatchLog[]): string {
  const first = new Map<string, string>();
  for (const log of logs) {
    for (const e of log.events) {
      const battler = e.kind === "Decision" && e.error !== undefined ? log.battlers[Number(e.agent.slice(1))]! : undefined;
      if (battler !== undefined && !first.has(battler)) first.set(battler, `\n${battler} first failed as ${(e as Decision).agent} at tick ${e.tick}, ${where(log)}: ${(e as Decision).error}`);
    }
  }
  return [...first.values()].join("");
}

/** One match: how it ended and a line per fighter. */
export function matchText(log: MatchLog): string {
  const all = rows(log);
  const keys = Object.keys(all[0]!.stats);
  const lines = all.map((r) => [r.place, r.id, r.battler, r.failed, ...keys.map((key) => r.stats[key]!)]);
  return `${where(log)}: ended at tick ${log.events.at(-1)!.tick}\n` + table([["#", "id", "battler", "failed", ...keys], ...lines]) + failures([log]);
}

/** Many matches: a line per battler, best mean place first, then the worst matches of `focus`. */
export function seriesText(logs: MatchLog[], focus?: string): string {
  const by = new Map<string, Row[]>();
  const all = logs.flatMap((log) => rows(log).map((row) => ({ row, log })));
  for (const { row } of all) by.set(row.battler, [...(by.get(row.battler) ?? []), row]);
  const keys = numbers(all[0]?.row.stats);
  const mean = (of: Row[], pick: (row: Row) => number) => (of.reduce((sum, row) => sum + pick(row), 0) / of.length).toFixed(2);
  const body = [...by]
    .map(([battler, of]) => [battler, of.length, mean(of, (r) => r.place), of.filter((r) => r.place === 1).length, of.reduce((sum, r) => sum + r.failed, 0), ...keys.map((key) => mean(of, (r) => r.stats[key] as number))])
    .sort((a, b) => Number(a[2]) - Number(b[2]));
  let text = `${logs.length} matches\n` + table([["battler", "fighters", "mean place", "wins", "failed", ...keys], ...body]);
  const worst = all.filter(({ row }) => row.battler === focus).sort((a, b) => b.row.place - a.row.place).slice(0, 3); // prettier-ignore
  const again = ({ config }: MatchLog) => `${config.map === undefined ? "" : `--map ${config.map} `}--seed ${config.seed}`;
  if (worst.length > 0) text += `\nworst for ${focus}:\n` + worst.map(({ row, log }) => `  place ${row.place} as ${row.id}${words(row.stats)}: ${again(log)}`).join("\n");
  return text + failures(logs);
}

/** One fighter from tick `from` to tick `to`. */
export function inspectText(log: MatchLog, id: string, from = 0, to = Infinity): string {
  if (!log.battlers[Number(id.slice(1))] || !/^a\d+$/.test(id)) throw new Error(`no fighter "${id}": the log has a0 to a${log.battlers.length - 1}`);
  const plain = () =>
    log.events.flatMap((e) =>
      e.kind === "Decision" && e.agent === id && e.tick >= from && e.tick <= to
        ? [`tick ${e.tick}: sees ${JSON.stringify(e.observation)}\n  ${e.action ? `does: ${JSON.stringify(e.action)}` : `FAILED: ${e.error}`}`]
        : [],
    );
  return [`${id}, ${log.battlers[Number(id.slice(1))]}, in ${where(log)}`, ...(getArena(log.arena).inspect?.(log, id, from, to) ?? plain())].join("\n");
}
