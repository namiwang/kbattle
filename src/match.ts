// A match: asks the battlers at every decision, steps the world, and logs every tick and every decision.

import { DECISION_TICKS } from "./sim/constants.ts";
import { getMap } from "./sim/maps.ts";
import { fighterRandom } from "./sim/numbers.ts";
import { perceive } from "./sim/perceive.ts";
import { checkAction, ended, snapshot, spawn, step, type Snapshot } from "./sim/sim.ts";
import type { Action, Config, Create, Decide, Observation } from "./sim/types.ts";

/** A battler as a match fields it: `name` is what the log calls it. */
export type Battler = { name: string; create: Create };

export type MatchLog = { config: Config; battlers: string[]; events: Event[] };

/** In the order things happened. A decision is logged at the tick it was made, after that tick's snapshot. */
export type Event =
  | { kind: "Tick"; tick: number; snapshot: Snapshot; hits?: [by: string, target: string][] } // the bullets that hit in this step
  | { kind: "Decision"; tick: number; agent: string; observation: Observation; action?: Action; error?: string } // error: why it failed
  | { kind: "End"; tick: number; ranking: string[] };

/**
 * Plays one match and returns its log. Fighters are a0, a1, … in list order. A battler that throws, at the
 * start or at a decision, or answers what is not an action, fails that decision: its fighter keeps doing
 * what it was doing. The same config and battlers give the same log.
 */
export async function runMatch(config: Config, battlers: Battler[], onEvent?: (event: Event) => void): Promise<MatchLog> {
  if (battlers.length < 2 || battlers.length > 16) throw new Error(`a match takes 2 to 16 battlers, not ${battlers.length}`);
  const { width, height, obstacles } = getMap(config.map);
  const map = { width, height, obstacles: obstacles.map((o) => o.vertices) };
  const ids = battlers.map((_, i) => `a${i}`);
  const log: MatchLog = { config, battlers: battlers.map((b) => b.name), events: [] };
  const emit = (event: Event): void => {
    log.events.push(event);
    onEvent?.(event);
  };

  const decides = new Map<string, Decide>();
  for (const [i, id] of ids.entries()) {
    const init = { id, map: structuredClone(map), random: fighterRandom(config.seed, i) };
    const made = await attempt(() => battlers[i]!.create(init));
    decides.set(id, "error" in made ? () => { throw made.error; } : made.value); // prettier-ignore
  }

  let state = spawn(config, ids);
  emit({ kind: "Tick", tick: 0, snapshot: snapshot(state) });
  for (;;) {
    const actions: Record<string, Action> = {};
    if (state.tick % DECISION_TICKS === 0) {
      for (const id of ids) {
        if (!state.agents.find((a) => a.id === id)!.alive) continue;
        const observation = perceive(state, id);
        const made = await attempt(() => decides.get(id)!(structuredClone(observation)));
        const action = "error" in made ? null : checkAction(made.value);
        if (action) actions[id] = action;
        emit({ kind: "Decision", tick: state.tick, agent: id, observation, ...(action ? { action } : { error: "error" in made ? text(made.error) : "not an action" }) });
      }
    }
    state = step(state, actions);
    const hits = state.recent.at(-1)!.hits.map(({ by, target }): [string, string] => [by, target]);
    emit({ kind: "Tick", tick: state.tick, snapshot: snapshot(state), ...(hits.length > 0 && { hits }) });
    const ranking = ended(state);
    if (ranking) {
      emit({ kind: "End", tick: state.tick, ranking });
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
