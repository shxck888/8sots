import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

// Vercel's ignore command uses 0 to skip and 1 to build.
const previous = process.env.VERCEL_GIT_PREVIOUS_SHA;
const current = process.env.VERCEL_GIT_COMMIT_SHA;
const commit = /^[a-f0-9]{40,64}$/i;

if (!previous || !current || !commit.test(previous) || !commit.test(current) || previous === current) {
  console.log("HRMS: building because this is a first, manual, or repeated deployment.");
  process.exit(1);
}

const result = spawnSync("git", ["diff", "--quiet", previous, current, "--", "."], {
  cwd: fileURLToPath(new URL("..", import.meta.url)),
  encoding: "utf8",
});

if (result.status === 0) {
  console.log("HRMS: no changes inside the HRMS directory; skipping this deployment.");
  process.exit(0);
}

console.log(result.status === 1
  ? "HRMS: source changes detected; building."
  : "HRMS: comparison unavailable; building to avoid missing an update.");
process.exit(1);
