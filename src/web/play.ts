// The page's worker: one match, in the visitor's browser, off the page's thread.

import { field, type Entry } from "../load.ts";
import { runMatch, type MatchLog } from "../match.ts";
import type { Config } from "../sim/types.ts";

export type Ask = { config: Config; battlers: Entry[] };
/** `asking`: that fighter's code is about to run. Then the log, or why there is none. */
export type Answer = { asking: string } | { log: MatchLog } | { error: string };

const say = (answer: Answer) => postMessage(answer);

onmessage = async ({ data: { config, battlers } }: MessageEvent<Ask>) => {
  try {
    say({ log: await runMatch(config, await field(battlers, (id) => id !== null && say({ asking: id }))) });
  } catch (error) {
    say({ error: error instanceof Error ? error.message : String(error) });
  }
};
