// What a battle log says, as text: each fighter's numbers, and one fighter decision by decision.

import type { Stats } from "../../arena.ts";
import type { Event, MatchLog } from "../../match.ts";
import { BULLET_DAMAGE, TICK_MS } from "./constants.ts";
import type { Snapshot } from "./sim.ts";
import type { Action, Observation } from "./types.ts";

type Decision = Extract<Event, { kind: "Decision" }>;

const seconds = (tick: number) => `${((tick * TICK_MS) / 1000).toFixed(1)} s`;

export function stats(log: MatchLog): Record<string, Stats> {
  const made = new Map(log.battlers.map((_, i) => [`a${i}`, { kills: 0, dealt: 0, taken: 0, end: "" }]));
  const row = (id: string) => made.get(id)!;
  let alive = new Map<string, number>(); // id → hp
  for (const event of log.events) {
    if (event.kind !== "Tick") continue;
    const snapshot: Snapshot = event.snapshot;
    const now = new Map(snapshot.agents.map(([id, , , , hp]) => [id, hp]));
    for (const [by, target] of snapshot.hits ?? []) {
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
  return Object.fromEntries(made);
}

/** At each decision what happened since the last, what the fighter saw, what it did; and its death. */
export function inspect(log: MatchLog, id: string, from: number, to: number): string[] {
  const out: string[] = [];
  let since: string[] = [];
  for (const event of log.events) {
    if (event.kind === "Tick") {
      const snapshot: Snapshot = event.snapshot;
      for (const [by, target] of snapshot.hits ?? []) {
        if (target === id) since.push(`hit by ${by}`);
        if (by === id) since.push(`hit ${target}`);
      }
      const died = since.length > 0 && since.at(-1)!.startsWith("hit by") && !snapshot.agents.some((a) => a[0] === id);
      if (died && event.tick >= from && event.tick <= to) out.push(`tick ${event.tick} (${seconds(event.tick)}): ${since.join(", ")}: dead`);
      if (died) since = [];
    }
    if (event.kind !== "Decision" || event.agent !== id) continue;
    if (event.tick >= from && event.tick <= to) out.push(decisionText(event, since));
    since = [];
  }
  return out;
}

function decisionText({ tick, observation, action: did, error }: Decision, since: string[]): string {
  const { self, visible, heard, incoming }: Observation = observation;
  const action: Action | undefined = did;
  const lines = [`tick ${tick} (${seconds(tick)}): hp ${self.hp} at (${self.pos.x}, ${self.pos.y}) facing ${self.facing}, ${self.kills} kills`];
  if (since.length > 0) lines.push(`  since: ${since.join(", ")}`);
  if (visible.length > 0) lines.push(`  sees: ${visible.map((v) => `${v.id} at ${v.bearing}° ${v.dist} m${v.moving ? " moving" : ""}`).join("; ")}`);
  if (heard.length > 0) lines.push(`  hears: ${heard.map((h) => `${h.kind} at ${h.bearing}° ${h.dist}`).join("; ")}`);
  if (incoming.length > 0) lines.push(`  incoming from: ${incoming.map((i) => `${i.bearing}°`).join(", ")}`);
  lines.push(action ? `  does: ${action.move}, turn ${action.turn}, ${action.fire ? "fire" : "hold fire"}${action.note === undefined ? "" : `  note: ${action.note}`}` : `  FAILED: ${error}`);
  return lines.join("\n");
}
