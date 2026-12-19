const { _electron: electron } = require("playwright-core");
const fs = require("node:fs");
const path = require("node:path");
const { tmpdir } = require("node:os");
const assert = require("node:assert/strict");
const windows = require("../tests/windows.cjs");

(async () => {
  if (process.env.GITHUB_ACTIONS !== "true") throw Error("Run only on a hosted build machine");
  const dir = fs.mkdtempSync(path.join(tmpdir(), "lm-packaged-"));
  const platform = process.platform;
  const base = fs
    .readdirSync("release")
    .find(
      (n) =>
        n.startsWith(
          platform === "darwin" ? "mac" : platform === "win32" ? "win-unpacked" : "linux-unpacked",
        ) && fs.statSync(path.join("release", n)).isDirectory(),
    );
  const executablePath = path.resolve(
    "release",
    base,
    platform === "darwin"
      ? "LinguaMate.app/Contents/MacOS/LinguaMate"
      : platform === "win32"
        ? "LinguaMate.exe"
        : "linguamate",
  );
  const app = await electron.launch({
    executablePath,
    env: { ...process.env, LM_TEST_DIR: dir },
    timeout: 65000,
  });
  try {
    assert.ok(await app.evaluate(({ app }) => app.isPackaged));
    const { main: win } = await windows(app, 45000);
    await win.getByLabel("My native language").selectOption("es", { timeout: 30000 });
    await win.getByLabel("I want to learn").selectOption("fr");
    await win.getByRole("button", { name: "Get started" }).click();
    await win.getByText("Offline demo").waitFor();
    await win.getByRole("button", { name: "Demo call" }).click();
    await win.getByRole("button", { name: "Play sample" }).click();
    await win.getByText("Sample feedback", { exact: false }).first().waitFor();
    await win.getByRole("button", { name: "End", exact: true }).click();
    console.log("Packaged service, bundled UI and demo conversation passed.");
  } finally {
    await app.close();
    fs.rmSync(dir, { force: true, recursive: true, maxRetries: 5 });
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
