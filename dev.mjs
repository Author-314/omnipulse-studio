import { existsSync, rmSync } from "node:fs";
import { spawn } from "node:child_process";

if (existsSync("frontend/.next/BUILD_ID")) {
  rmSync("frontend/.next", { recursive: true, force: true });
}

const procs = [
  spawn("npm --prefix backend run dev", { stdio: "inherit", shell: true }),
  spawn("npm --prefix frontend run dev", { stdio: "inherit", shell: true }),
];

const stop = () => {
  for (const p of procs) p.kill();
  process.exit(0);
};

process.on("SIGINT", stop);
process.on("SIGTERM", stop);
