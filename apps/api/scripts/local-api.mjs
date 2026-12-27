import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { closeSync, openSync, readFileSync, writeFileSync } from "node:fs";
import { spawn, spawnSync } from "node:child_process";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const schema = readFileSync(resolve(root, "prisma/schema.prisma"), "utf8")
  .replace('provider = "prisma-client-js"', 'provider = "prisma-client-js"\n  output = "../generated/sqlite-client"')
  .replace('provider = "postgresql"', 'provider = "sqlite"')
  .replace(/\s+@db\.VarChar\(\d+\)/g, "");
const schemaPath = resolve(root, "prisma/local.generated.prisma");
writeFileSync(schemaPath, schema);
const databaseFile = resolve(root, "prisma/demo.sqlite");
closeSync(openSync(databaseFile, "a"));
const env = { ...process.env, LOCAL_DEMO_DB: "1", DATABASE_URL: "file:./demo.sqlite" };
const prisma = resolve(dirname(require.resolve("prisma/package.json")), "build/index.js");
for (const args of [["generate"], ["db", "push", "--skip-generate"]]) {
  const result = spawnSync(process.execPath, [prisma, ...args, "--schema", schemaPath], { cwd: root, env, stdio: "inherit" });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
console.log("Local demo database enabled. PostgreSQL data is unchanged.");
env.DATABASE_URL = `file:${databaseFile.replaceAll("\\", "/")}`;
const child = spawn(process.execPath, [require.resolve("tsx/cli"), "watch", "src/server.ts"], { cwd: root, env, stdio: "inherit" });
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill(signal));
child.on("exit", code => process.exit(code ?? 0));
