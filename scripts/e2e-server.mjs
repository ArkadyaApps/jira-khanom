// Serves the built site for Playwright with a fresh local D1 database.
// Never touches the production database: everything runs with --local.
import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

const port = process.argv[2] ?? "8788";
const state = mkdtempSync(join(tmpdir(), "jira-e2e-"));
const require = createRequire(import.meta.url);
const wrangler = join(dirname(require.resolve("wrangler/package.json")), "bin", "wrangler.js");
const env = { ...process.env, CI: "1", WRANGLER_SEND_METRICS: "false" };

execFileSync(
  process.execPath,
  [wrangler, "d1", "migrations", "apply", "jira-khanom-db", "--local", "--persist-to", state],
  { stdio: "inherit", env },
);

const server = spawn(
  process.execPath,
  [wrangler, "pages", "dev", "dist", "--ip", "127.0.0.1", "--port", port, "--persist-to", state],
  { stdio: "inherit", env },
);
server.on("exit", (code) => process.exit(code ?? 0));
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => server.kill(signal));
