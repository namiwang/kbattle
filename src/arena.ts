// What an arena is: one game. The match loop, the commands and the page know a game through this and nothing else.

import type { MatchLog } from "./match.ts";

/** `map` is one of the arena's maps, when it has any. */
export type Config = { seed: number; map?: string };

/** One battler: called once per fighter with what it is told, and what it returns is asked at every decision of that fighter. */
export type Create = (init: any) => Decide | Promise<Decide>;
export type Decide = (see: any) => unknown; // an action of the arena, or a promise of one; checked by the arena

/** What a log says of one fighter besides its place. Numbers are averaged over a series; words tell how it ended. */
export type Stats = Record<string, number | string>;

/** A game. `State` is its world, read-only: a step builds a new one. */
export type Arena<State = any, Snapshot = any> = {
  fighters: [min: number, max: number];
  maps: string[]; // empty when the game has no maps
  tickMs: number; // how long a tick lasts when a match is watched
  bots: Record<string, Create>;
  /** The world at tick 0, the same for the same config and ids (a0, a1, …). */
  start(config: Config, ids: string[]): State;
  /** What a battler is told at the start, besides its id and `random`. */
  tell(state: State, id: string): object;
  /** Whom to ask before the next step, in order. Often nobody. */
  asks(state: State): string[];
  see(state: State, id: string): unknown;
  /** The action in what a battler returned; null when it is not one. */
  check(raw: unknown): object | null;
  /** One tick. `actions` holds the answers of those asked; whoever failed is missing, and the game says what that means. */
  step(state: State, actions: Record<string, any>): State;
  /** The tick as the log keeps it: all the page and the texts have to go by. */
  snapshot(state: State): Snapshot;
  /** The ranking, best first, once the match is over; null before. */
  ended(state: State): string[] | null;
  /** Per fighter id. Without it a table has places and failed decisions only. */
  stats?(log: MatchLog): Record<string, Stats>;
  /** One fighter between two ticks, as lines. Without it, its observations and actions as JSON. */
  inspect?(log: MatchLog, id: string, from: number, to: number): string[];
};

/** How the page shows an arena: lives beside it in view.ts, and is loaded by the page only. */
export type View<Snapshot = any> = {
  /** Paints one tick over the whole canvas. `colors` is per fighter id. */
  draw(ctx: CanvasRenderingContext2D, config: Config, snapshot: Snapshot, colors: Record<string, string>, selected: string | null): void;
  /** The fighter at a point of the canvas, in its pixels. */
  pick(snapshot: Snapshot, x: number, y: number): string | null;
};
