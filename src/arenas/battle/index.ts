// battle as an arena: a top-down battle royale. Its rules for an author are in README.md beside this file.

import type { Arena } from "../../arena.ts";
import { BOTS } from "./bots.ts";
import { DECISION_TICKS, TICK_MS } from "./constants.ts";
import { MAPS } from "./maps.ts";
import { perceive } from "./perceive.ts";
import { checkAction, ended, snapshot, spawn, step, type Snapshot } from "./sim.ts";
import { inspect, stats } from "./text.ts";
import type { WorldState } from "./types.ts";

export const battle: Arena<WorldState, Snapshot> = {
  fighters: [2, 16],
  maps: Object.keys(MAPS),
  tickMs: TICK_MS,
  bots: BOTS,
  start: spawn,
  tell: ({ map: { width, height, obstacles } }) => ({ map: { width, height, obstacles: obstacles.map((o) => o.vertices) } }),
  asks: (state) => (state.tick % DECISION_TICKS === 0 ? state.agents.filter((a) => a.alive).map((a) => a.id) : []),
  see: perceive,
  check: checkAction,
  step, // a fighter that failed its decision keeps doing what it was doing
  snapshot,
  ended,
  stats,
  inspect,
};
