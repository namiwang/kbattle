// dummy: a second arena, as small as one gets. It is here so that nothing outside an arena's folder knows a
// game's rules. Twenty rounds; each round everyone picks 1 to 5 and the highest pick nobody else made scores
// its value. See README.md beside this file.

import type { Arena } from "../../arena.ts";

const ROUNDS = 20;

type Numbers = Record<string, number>; // per fighter id
type State = { tick: number; ids: string[]; scores: Numbers; picks: Numbers };
/** After a round: what each fighter picked in it, and the scores. */
export type Snapshot = { picks: Numbers; scores: Numbers };

export const dummy: Arena<State, Snapshot> = {
  fighters: [2, 8],
  maps: [],
  tickMs: 500,
  bots: {
    dice: (init: { random(): number }) => () => ({ pick: 1 + Math.floor(init.random() * 5) }),
    stubborn: () => () => ({ pick: 4 }),
  },
  start: (_, ids) => ({ tick: 0, ids, scores: Object.fromEntries(ids.map((id) => [id, 0])), picks: {} }),
  tell: ({ ids }) => ({ fighters: ids, rounds: ROUNDS }),
  asks: ({ ids }) => ids,
  see: ({ tick, scores, picks }) => ({ round: tick + 1, scores, last: picks }),
  check(raw) {
    const { pick, note } = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
    if (!Number.isInteger(pick) || (pick as number) < 1 || (pick as number) > 5) return null;
    return { pick, ...(typeof note === "string" && note !== "" && { note: note.slice(0, 200) }) };
  },
  // A fighter that failed its decision sits the round out.
  step({ tick, ids, scores }, actions) {
    const picks: Numbers = Object.fromEntries(ids.flatMap((id) => (actions[id] ? [[id, actions[id].pick]] : [])));
    const alone = Object.entries(picks).filter(([, pick]) => Object.values(picks).filter((p) => p === pick).length === 1);
    const [winner, value] = alone.sort((a, b) => b[1] - a[1])[0] ?? [];
    return { tick: tick + 1, ids, picks, scores: winner === undefined ? scores : { ...scores, [winner]: scores[winner]! + value! } };
  },
  snapshot: ({ picks, scores }) => ({ picks, scores }),
  ended: ({ tick, ids, scores }) => (tick < ROUNDS ? null : [...ids].sort((a, b) => scores[b]! - scores[a]!)),
  stats(log) {
    const { scores }: Snapshot = log.events.findLast((e) => e.kind === "Tick")!.snapshot;
    return Object.fromEntries(Object.entries(scores).map(([id, score]) => [id, { score }]));
  },
};
