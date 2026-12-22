// `pnpm dev` serves the page and, behind /match, the runner.
import { defineConfig } from "vite";
import { startRunner } from "./src/runner.ts";

export default defineConfig({
  plugins: [
    {
      name: "runner",
      apply: () => !process.env.VITEST, // vitest reads this file too
      async configureServer(server) {
        const runner = await startRunner();
        server.httpServer?.once("close", () => runner.dispose());
        server.middlewares.use("/match", async (req, res) => {
          const chunks: Buffer[] = [];
          for await (const chunk of req) chunks.push(chunk);
          const answer = await runner.fetch("http://runner/match", { method: req.method, body: Buffer.concat(chunks) });
          res.writeHead(answer.status, { "content-type": "application/json" }).end(await answer.text());
        });
      },
    },
  ],
});
