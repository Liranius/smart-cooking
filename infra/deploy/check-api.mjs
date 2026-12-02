import { fork } from "node:child_process";
import { once } from "node:events";
import process from "node:process";
import { strict as assert } from "node:assert";

const { AbortSignal, fetch } = globalThis;
const port = "43197";
const api = fork("dist/main.js", [], {
  cwd: process.argv[2],
  env: {
    ...process.env,
    NODE_PATH: "",
    NODE_ENV: "production",
    PORT: port,
    JWT_SECRET: "local-release-verification",
    OWNER_USERNAME: "release-check",
    OWNER_PASSWORD_HASH: "unused-in-health-check",
    DEEPSEEK_API_KEY: "unused-in-health-check",
  },
});
const exited = once(api, "exit");
try {
  const [message] = await Promise.race([
    once(api, "message", { signal: AbortSignal.timeout(30_000) }),
    exited.then(([code]) => {
      throw new Error(`Packaged API exited before readiness (${code})`);
    }),
  ]);
  assert.equal(message, "ready");
  const response = await fetch(`http://127.0.0.1:${port}/health`, {
    signal: AbortSignal.timeout(5000),
  });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).status, "ok");
} finally {
  api.kill();
  await exited;
}
