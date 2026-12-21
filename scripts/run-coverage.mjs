import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const repoRoot = process.cwd();
const coverageDir = path.join(repoRoot, "coverage");
const rawLcovPath = path.join(coverageDir, "lcov.raw.info");
const finalLcovPath = path.join(coverageDir, "lcov.info");
const testsDir = path.join(repoRoot, "tests");

fs.mkdirSync(coverageDir, { recursive: true });

const testFiles = fs
  .readdirSync(testsDir)
  .filter((name) => name.endsWith(".test.ts"))
  .sort()
  .map((name) => path.join("tests", name));

if (testFiles.length === 0) {
  console.error("No test files found in tests/.");
  process.exit(1);
}

const result = spawnSync(
  process.execPath,
  [
    "--import",
    "tsx",
    "--test",
    "--experimental-test-coverage",
    "--test-coverage-exclude=tests/**",
    "--test-reporter=spec",
    "--test-reporter-destination=stdout",
    "--test-reporter=lcov",
    `--test-reporter-destination=${rawLcovPath}`,
    ...testFiles,
  ],
  {
    cwd: repoRoot,
    stdio: "inherit",
    env: process.env,
  }
);

if (fs.existsSync(rawLcovPath)) {
  const raw = fs.readFileSync(rawLcovPath, "utf8");
  const records = raw
    .split("end_of_record")
    .map((block) => block.trim())
    .filter(Boolean);

  const keptRecords = records.filter((block) => {
    const sfLine = block.split(/\r?\n/).find((line) => line.startsWith("SF:"));
    if (!sfLine) return false;
    const relPath = sfLine.slice(3).replaceAll("\\", "/");
    if (relPath.startsWith("..") || path.isAbsolute(relPath)) return false;
    if (relPath.startsWith("tests/") || relPath.startsWith("node_modules/")) return false;
    if (relPath.endsWith(".json")) return false;
    return relPath.startsWith("src/") || relPath.startsWith("server/") || relPath === "server.ts";
  });

  const normalized = keptRecords
    .map((block) => block.replace(/^SF:(.+)$/m, (_, p) => `SF:${p.replaceAll("\\", "/")}`))
    .join("\nend_of_record\n");

  fs.writeFileSync(finalLcovPath, normalized ? `${normalized}\nend_of_record\n` : "", "utf8");
  fs.rmSync(rawLcovPath, { force: true });
}

if (result.status !== 0) {
  process.exit(result.status ?? 1);
}
