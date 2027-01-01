import { spawnSync } from "node:child_process";
import { copyFileSync, mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

let root: string;
let first: string;
let websiteOnly: string;
let hrmsChange: string;
let websiteAgain: string;

function git(...args: string[]) {
  const result = spawnSync("git", args, { cwd: root, encoding: "utf8" });
  if (result.status !== 0) throw new Error(result.stderr);
  return result.stdout.trim();
}

function commit(message: string) {
  git("add", ".");
  git("-c", "user.name=Deployment Test", "-c", "user.email=deployment@example.test", "commit", "-qm", message);
  return git("rev-parse", "HEAD");
}

function check(previous?: string, current?: string) {
  const env = { ...process.env };
  delete env.VERCEL_GIT_PREVIOUS_SHA;
  delete env.VERCEL_GIT_COMMIT_SHA;
  if (previous !== undefined) env.VERCEL_GIT_PREVIOUS_SHA = previous;
  if (current !== undefined) env.VERCEL_GIT_COMMIT_SHA = current;
  return spawnSync(process.execPath, [join(root, "hrms/scripts/ignore-unaffected-build.mjs")], { env });
}

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), "hrms-deployment-test-"));
  mkdirSync(join(root, "hrms/scripts"), { recursive: true });
  copyFileSync(new URL("../scripts/ignore-unaffected-build.mjs", import.meta.url), join(root, "hrms/scripts/ignore-unaffected-build.mjs"));
  writeFileSync(join(root, "index.html"), "website v1");
  writeFileSync(join(root, "hrms/app.txt"), "HRMS v1");
  git("init", "-q");
  first = commit("Initial source");
  writeFileSync(join(root, "index.html"), "website v2");
  websiteOnly = commit("Website only");
  writeFileSync(join(root, "hrms/app.txt"), "HRMS v2");
  hrmsChange = commit("HRMS update");
  writeFileSync(join(root, "index.html"), "website v3");
  websiteAgain = commit("Another website update");
});

afterAll(() => rmSync(root, { recursive: true, force: true }));

describe("HRMS deployment scope", () => {
  it("skips website-only updates", () => {
    expect(check(first, websiteOnly).status).toBe(0);
    expect(check(hrmsChange, websiteAgain).status).toBe(0);
  });

  it("builds HRMS changes, including changes across several commits", () => {
    expect(check(websiteOnly, hrmsChange).status).toBe(1);
    expect(check(first, websiteAgain).status).toBe(1);
  });

  it("allows first, manual and repeated deployments", () => {
    expect(check().status).toBe(1);
    expect(check(undefined, first).status).toBe(1);
    expect(check(first, first).status).toBe(1);
  });

  it("builds when commit history is unavailable or invalid", () => {
    expect(check("f".repeat(40), websiteAgain).status).toBe(1);
    expect(check("invalid", websiteAgain).status).toBe(1);
  });
});
