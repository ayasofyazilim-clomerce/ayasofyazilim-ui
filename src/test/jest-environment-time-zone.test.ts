import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { zone } from "./fixtures/time-zone-leak/zone";

// `jest-environment.js` runs a file with a `@time-zone` pragma in that zone.
// On teardown it must put the process's own zone back, or the next file in the
// same worker runs in the previous file's zone. Deleting TZ did not do that on
// Windows (Node 26), where the process stayed in the last zone it was given.
const root = join(__dirname, "..", "..");
const fixtures = join(__dirname, "fixtures", "time-zone-leak");

it("puts the process's own time zone back for the next test file", () => {
  // As a worker started without TZ.
  const env: NodeJS.ProcessEnv = { ...process.env };
  delete env.TZ;
  const fresh = spawnSync(process.execPath, ["-p", `(${zone})()`], {
    env,
    encoding: "utf8",
  });
  const expectedZone = fresh.stdout.trim();
  expect(expectedZone).toMatch(/ -?\d+ -?\d+$/);

  // The repo's Jest config on the two fixture files only, in one process and
  // in name order, so the file with the pragma runs first.
  const run = spawnSync(
    process.execPath,
    [
      require.resolve("jest/bin/jest"),
      "--config",
      join(root, "jest.config.ts"),
      "--roots",
      fixtures,
      "--testMatch",
      "**/*.fixture.ts",
      "--testSequencer",
      join(fixtures, "sequencer.cjs"),
      "--runInBand",
      "--ci",
      "--no-watchman",
    ],
    {
      cwd: root,
      env: { ...env, EXPECTED_ZONE: expectedZone },
      encoding: "utf8",
    }
  );
  const output = run.stdout + run.stderr;
  expect(output).toMatch(/Tests:\s+2 passed, 2 total/);
  expect(run.status).toBe(0);
}, 120_000);
