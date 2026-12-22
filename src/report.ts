// What a log says, as text: the table of one match, the table of many, and one fighter decision by decision.

import type { Event, MatchLog } from "./match.ts";
import { BULLET_DAMAGE, TICK_MS } from "./sim/constants.ts";

type Decision = Extract<Event, { kind: "Decision" }>;
export type Row = { id: string; battler: string; place: number; kills: number; dealt: number; taken: number; failed: number; end: string };

const seconds = (tick: number) => `${((tick * TICK_MS) / 1000).toFixed(1)} s`;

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
  const made = new Map(log.battlers.map((battler, i) => [`a${i}`, { id: `a${i}`, battler, place: 0, kills: 0, dealt: 0, taken: 0, failed: 0, end: "" }]));
  const row = (id: string) => made.get(id)!;
  let alive = new Map<string, number>(); // id → hp
  for (const event of log.events) {
    if (event.kind === "Decision" && event.error !== undefined) row(event.agent).failed += 1;
    if (event.kind !== "Tick") continue;
    const now = new Map(event.snapshot.agents.map(([id, , , , hp]) => [id, hp]));
    for (const [by, target] of event.hits ?? []) {
      row(by).dealt += BULLET_DAMAGE;
      row(target).taken += BULLET_DAMAGE;
      if (alive.has(target) && !now.has(target) && row(target).end === "") {
        row(by).kills += 1;
        row(target).end = `killed by ${by} at ${seconds(event.tick)}`;
      }
    }
    alive = now;
  }
  for (const [id, hp] of alive) row(id).end = `alive, ${hp} hp`;
  end.ranking.forEach((id, i) => (row(id).place = i + 1));
  return end.ranking.map(row);
}

/** The first failed decision of each battler that has one, a line each: a battler that crashes must not pass for a weak one. */
function failures(logs: MatchLog[]): string {
  const first = new Map<string, string>();
  for (const log of logs) {
    for (const e of log.events) {
      const battler = e.kind === "Decision" && e.error !== undefined ? log.battlers[Number(e.agent.slice(1))]! : undefined;
      if (battler !== undefined && !first.has(battler)) first.set(battler, `\n${battler} first failed as ${(e as Decision).agent} at tick ${e.tick}, ${log.config.map}, seed ${log.config.seed}: ${(e as Decision).error}`);
    }
  }
  return [...first.values()].join("");
}

/** One match: how it ended and a line per fighter. */
export function matchText(log: MatchLog): string {
  const lines = rows(log).map((r) => [r.place, r.id, r.battler, r.kills, r.dealt, r.taken, r.failed, r.end]);
  const { config } = log;
  return `${config.map}, seed ${config.seed}: ended at ${seconds(log.events.at(-1)!.tick)}\n` + table([["#", "id", "battler", "kills", "dealt", "taken", "failed", "end"], ...lines]) + failures([log]);
}

/** Many matches: a line per battler, best mean place first, then the worst matches of `focus`. */
export function seriesText(logs: MatchLog[], focus?: string): string {
  const by = new Map<string, Row[]>();
  const all = logs.flatMap((log) => rows(log).map((row) => ({ row, log })));
  for (const { row } of all) by.set(row.battler, [...(by.get(row.battler) ?? []), row]);
  const mean = (of: Row[], pick: (row: Row) => number) => of.reduce((sum, row) => sum + pick(row), 0) / of.length;
  const lines = [...by].map(([battler, of]) => ({ battler, of, place: mean(of, (r) => r.place) })).sort((a, b) => a.place - b.place);
  const body = lines.map(({ battler, of, place }) => [
    battler, of.length, place.toFixed(2), of.filter((r) => r.place === 1).length, mean(of, (r) => r.kills).toFixed(2),
    Math.round(mean(of, (r) => r.dealt)), Math.round(mean(of, (r) => r.taken)), of.reduce((sum, r) => sum + r.failed, 0),
  ]); // prettier-ignore
  let text = `${logs.length} matches\n` + table([["battler", "fighters", "mean place", "wins", "kills", "dealt", "taken", "failed"], ...body]);
  const worst = all.filter(({ row }) => row.battler === focus).sort((a, b) => b.row.place - a.row.place).slice(0, 3); // prettier-ignore
  if (worst.length > 0) text += `\nworst for ${focus}:\n` + worst.map(({ row, log }) => `  place ${row.place} as ${row.id}, ${row.end}: --map ${log.config.map} --seed ${log.config.seed}`).join("\n");
  return text + failures(logs);
}

/** One fighter from tick `from` to tick `to`: at each decision what happened since the last, what it saw, what it did. */
export function inspectText(log: MatchLog, id: string, from = 0, to = Infinity): string {
  if (!log.battlers[Number(id.slice(1))] || !/^a\d+$/.test(id)) throw new Error(`no fighter "${id}": the log has a0 to a${log.battlers.length - 1}`);
  const out: string[] = [`${id}, ${log.battlers[Number(id.slice(1))]}, in ${log.config.map}, seed ${log.config.seed}`];
  let since: string[] = [];
  for (const event of log.events) {
    if (event.kind === "Tick") {
      for (const [by, target] of event.hits ?? []) {
        if (target === id) since.push(`hit by ${by}`);
        if (by === id) since.push(`hit ${target}`);
      }
      const died = since.length > 0 && since.at(-1)!.startsWith("hit by") && !event.snapshot.agents.some((a) => a[0] === id);
      if (died && event.tick >= from && event.tick <= to) out.push(`tick ${event.tick} (${seconds(event.tick)}): ${since.join(", ")}: dead`);
      if (died) since = [];
    }
    if (event.kind !== "Decision" || event.agent !== id) continue;
    if (event.tick >= from && event.tick <= to) out.push(decisionText(event, since));
    since = [];
  }
  return out.join("\n");
}

function decisionText({ tick, observation: { self, visible, heard, incoming }, action, error }: Decision, since: string[]): string {
  const lines = [`tick ${tick} (${seconds(tick)}): hp ${self.hp} at (${self.pos.x}, ${self.pos.y}) facing ${self.facing}, ${self.kills} kills`];
  if (since.length > 0) lines.push(`  since: ${since.join(", ")}`);
  if (visible.length > 0) lines.push(`  sees: ${visible.map((v) => `${v.id} at ${v.bearing}° ${v.dist} m${v.moving ? " moving" : ""}`).join("; ")}`);
  if (heard.length > 0) lines.push(`  hears: ${heard.map((h) => `${h.kind} at ${h.bearing}° ${h.dist}`).join("; ")}`);
  if (incoming.length > 0) lines.push(`  incoming from: ${incoming.map((i) => `${i.bearing}°`).join(", ")}`);
  lines.push(action ? `  does: ${action.move}, turn ${action.turn}, ${action.fire ? "fire" : "hold fire"}${action.note === undefined ? "" : `  note: ${action.note}`}` : `  FAILED: ${error}`);
  return lines.join("\n");
}
