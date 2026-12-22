// The runner on this machine: src/worker.ts under local workerd, for the commands, the page's dev server and the tests.

import { unstable_startWorker } from "wrangler";

export const startRunner = () =>
  unstable_startWorker({ config: new URL("../wrangler.jsonc", import.meta.url).pathname, dev: { server: { port: 0 }, inspector: false, logLevel: "error" } });
