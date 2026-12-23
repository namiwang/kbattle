// A match of any arena: asks the battlers when the arena says so, steps the world, and logs every tick and every decision.

import type { Config, Create, Decide } from "./arena.ts";
import { getArena } from "./arenas.ts";
import { fighterRandom } from "./numbers.ts";

/** A battler as a match fields it: `name` is what the log calls it. */
export type Battler = { name: string; create: Create };

/** `snapshot`, `observation` and `action` below are the arena's own. */
export type MatchLog = { arena: string; config: Config; battlers: string[]; events: Event[] };

/** In the order things happened. A decision is logged at the tick it was made, after that tick's snapshot. */
export type Event =
  | { kind: "Tick"; tick: number; snapshot: any }
  | { kind: "Decision"; tick: number; agent: string; observation: any; action?: any; error?: string } // error: why it failed
  | { kind: "End"; tick: number; ranking: string[] };

/**
 * Plays one match of the arena `name` and returns its log. Fighters are a0, a1, … in list order. A battler
 * that throws, at the start or at a decision, or answers what is not an action, fails that decision; what
 * that does to its fighter is the arena's to say. The same arena, config and battlers give the same log.
 */
export async function runMatch(name: string, config: Config, battlers: Battler[], onEvent?: (event: Event) => void): Promise<MatchLog> {
  const arena = getArena(name);
  const [min, max] = arena.fighters;
  if (battlers.length < min || battlers.length > max) throw new Error(`a match of ${name} takes ${min} to ${max} battlers, not ${battlers.length}`);
  if (arena.maps.length === 0 ? config.map !== undefined : !arena.maps.includes(config.map ?? "")) throw new Error(arena.maps.length === 0 ? `${name} has no maps` : `no map "${config.map}" in ${name}: there are ${arena.maps.join(", ")}`);
  const ids = battlers.map((_, i) => `a${i}`);
  const log: MatchLog = { arena: name, config, battlers: battlers.map((b) => b.name), events: [] };
  const emit = (event: Event): void => {
    log.events.push(event);
    onEvent?.(event);
  };

  let state = arena.start(config, ids);
  const decides = new Map<string, Decide>();
  for (const [i, id] of ids.entries()) {
    const init = { ...structuredClone(arena.tell(state, id)), id, random: fighterRandom(config.seed, i) };
    const made = await attempt(() => battlers[i]!.create(init));
    decides.set(id, "error" in made ? () => { throw made.error; } : made.value); // prettier-ignore
  }

  emit({ kind: "Tick", tick: 0, snapshot: arena.snapshot(state) });
  for (let tick = 0; ; ) {
    const actions: Record<string, object> = {};
    for (const id of arena.asks(state)) {
      const observation = arena.see(state, id);
      const made = await attempt(() => decides.get(id)!(structuredClone(observation)));
      const action = "error" in made ? null : arena.check(made.value);
      if (action) actions[id] = action;
      emit({ kind: "Decision", tick, agent: id, observation, ...(action ? { action } : { error: "error" in made ? text(made.error) : "not an action" }) });
    }
    state = arena.step(state, actions);
    emit({ kind: "Tick", tick: ++tick, snapshot: arena.snapshot(state) });
    const ranking = arena.ended(state);
    if (ranking) {
      emit({ kind: "End", tick, ranking });
      return log;
    }
  }
}

async function attempt<T>(run: () => T | Promise<T>): Promise<{ value: T } | { error: unknown }> {
  try {
    return { value: await run() };
  } catch (error) {
    return { error };
  }
}

/** What a throw says, cut to 200 characters. */
function text(error: unknown): string {
  try {
    return String(error instanceof Error ? error.message : error).slice(0, 200) || "error";
  } catch {
    return "error";
  }
}
