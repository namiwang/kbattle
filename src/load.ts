// Battlers to field: a bot of the arena by its name, or a file's text made into a battler right here, in Node and in a
// browser alike. Nothing fences that code in: whoever plays a match runs its battlers as their own code.

import { transform } from "sucrase";
import type { Create } from "./arena.ts";
import { getArena } from "./arenas.ts";
import type { Battler } from "./match.ts";

/** A battler to field: `bot/<name>`, or a name with the text of its file. */
export type Entry = { name: string; source?: string };

/** How long one answer may take before whoever plays the match gives it up. */
export const ANSWER_MS = 2_000;

// Goes on the battler's first line, so its line numbers stay. It keeps a match the same twice; it is no fence.
const SCOPE = "const Date = undefined, performance = undefined, crypto = undefined, fetch = undefined, Math = Object.create(globalThis.Math, { random: { value: undefined } }); ";

/**
 * The battlers of a match, in order; fighter a<i> is entries[i]. Text that does not compile, imports, or
 * exports no function is refused with the reason. `asking` hears which fighter's code is about to run and,
 * with null, that it has returned: a loop in a battler can only be stopped from outside its thread.
 */
export async function field(arena: string, entries: Entry[], asking: (id: string | null) => void = () => {}): Promise<Battler[]> {
  const { bots } = getArena(arena);
  const fielded: Battler[] = [];
  for (const [i, { name, source }] of entries.entries()) {
    if (source === undefined) {
      if (!name.startsWith("bot/") || !Object.hasOwn(bots, name.slice(4))) throw new Error(`"${name}" is no bot of ${arena}: there are ${Object.keys(bots).map((b) => `bot/${b}`).join(", ")}`);
      fielded.push({ name, create: bots[name.slice(4)]! });
      continue;
    }
    const during = <T>(run: () => T): T => {
      asking(`a${i}`);
      try {
        return run();
      } finally {
        asking(null);
      }
    };
    try {
      const js = transform(source, { transforms: ["typescript"], disableESTransforms: true }).code;
      if (/^\s*import\b(?!\s*\()/m.test(js) || /\bimport\s*\(/.test(js)) throw new Error("a battler imports nothing but types");
      asking(`a${i}`);
      const create: unknown = (await import(/* @vite-ignore */ `data:text/javascript;charset=utf-8,${encodeURIComponent(SCOPE + js)}`)).default;
      asking(null);
      if (typeof create !== "function") throw new Error("its default export is not a function");
      fielded.push({
        name,
        create: (init) => {
          const made = during(() => (create as Create)(init));
          return made instanceof Promise ? made.then((decide) => (see) => during(() => decide(see))) : (see) => during(() => made(see));
        },
      });
    } catch (error) {
      asking(null);
      throw new Error(`${name}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  return fielded;
}
