// The one runner, a Cloudflare Worker: POST /match plays a match and answers with its log. Bots run here;
// every other battler runs from its text in a Dynamic Worker of its own: no network, no clock, a CPU limit.

import { transform } from "sucrase";
import { BOTS } from "./bots.ts";
import { runMatch, type Battler } from "./match.ts";
import { fighterRandom } from "./sim/numbers.ts";
import type { Config } from "./sim/types.ts";

/** What POST /match takes. A battler is `bot/<name>`, or a name with the text of its file. */
export type MatchRequest = { config: Config; battlers: { name: string; source?: string }[] };

const CPU_MS = 2_000; // a fighter's CPU per match; workerd enforces it when deployed, not on a local machine
const SOURCE_CHARS = 100_000;

type Fighter = { ask(see: unknown): Promise<unknown> };
type Sandbox = { check(): Promise<void>; start(init: { id: string; map: unknown; seed: number; index: number }): Promise<Fighter> };
type Env = { LOADER: { get(id: string, code: () => unknown): { getEntrypoint(): Sandbox } } };

// What the battler's isolate runs. guard.js is evaluated before the battler's own module.
const GUARD = `for (const name of ["Date", "performance", "crypto"]) Object.defineProperty(globalThis, name, { value: undefined });
Math.random = undefined;`;
const MAIN = `import { RpcTarget, WorkerEntrypoint } from "cloudflare:workers";
import "./guard.js";
import create from "./battler.js";
const fighterRandom = ${fighterRandom.toString()};
class Fighter extends RpcTarget {
  #decide;
  constructor(decide) { super(); this.#decide = decide; }
  ask(see) { return this.#decide(see); }
}
export default class extends WorkerEntrypoint {
  check() { if (typeof create !== "function") throw new Error("its default export is not a function"); }
  async start({ id, map, seed, index }) { return new Fighter(await create({ id, map, random: fighterRandom(seed, index) })); }
}`;

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method !== "POST" || new URL(request.url).pathname !== "/match") return new Response("POST /match", { status: 404 });
    try {
      const { config, battlers } = (await request.json()) as MatchRequest;
      if (!Number.isInteger(config?.seed) || config.seed < 0) throw new Error("a seed is a whole number");
      if (!Array.isArray(battlers)) throw new Error("battlers is a list");
      const fielded: Battler[] = [];
      for (const { name, source } of battlers) fielded.push({ name: String(name), create: source === undefined ? bot(name) : await sandboxed(env, config, name, source) });
      return Response.json(await runMatch(config, fielded));
    } catch (error) {
      return Response.json({ error: error instanceof Error ? error.message : String(error) }, { status: 400 });
    }
  },
};

function bot(name: string) {
  const create = typeof name === "string" && name.startsWith("bot/") && Object.hasOwn(BOTS, name.slice(4)) ? BOTS[name.slice(4)] : undefined;
  if (!create) throw new Error(`"${name}" is no bot: there are ${Object.keys(BOTS).map((b) => `bot/${b}`).join(", ")}`);
  return create;
}

/** A battler from its text, refused with the reason when it does not compile, imports, or exports no function. */
async function sandboxed(env: Env, config: Config, name: string, source: string): Promise<Battler["create"]> {
  try {
    if (typeof source !== "string" || source.length > SOURCE_CHARS) throw new Error(`its source is text of at most ${SOURCE_CHARS} characters`);
    const js = transform(source, { transforms: ["typescript"], disableESTransforms: true }).code;
    if (/^\s*import\b(?!\s*\()/m.test(js) || /\bimport\s*\(/.test(js)) throw new Error("a battler imports nothing but types");
    const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(js));
    const id = [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
    const sandbox = env.LOADER.get(id, () => ({
      compatibilityDate: "2026-12-01",
      mainModule: "main.js",
      modules: { "main.js": MAIN, "guard.js": GUARD, "battler.js": js },
      globalOutbound: null,
      env: {},
      limits: { cpuMs: CPU_MS },
    })).getEntrypoint();
    await sandbox.check();
    return async (init) => {
      const fighter = await sandbox.start({ id: init.id, map: init.map, seed: config.seed, index: Number(init.id.slice(1)) });
      return (see) => fighter.ask(see);
    };
  } catch (error) {
    throw new Error(`${name}: ${error instanceof Error ? error.message : String(error)}`);
  }
}
