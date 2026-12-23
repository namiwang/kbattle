// The arenas there are. A new game is a folder under src/arenas and a line here, and one in src/web/main.ts for its view.

import type { Arena } from "./arena.ts";
import { battle } from "./arenas/battle/index.ts";
import { dummy } from "./arenas/dummy/index.ts";

export const ARENAS: Record<string, Arena> = { battle, dummy };

export function getArena(name: string): Arena {
  if (!Object.hasOwn(ARENAS, name)) throw new Error(`no arena "${name}": there are ${Object.keys(ARENAS).join(", ")}`);
  return ARENAS[name]!;
}
