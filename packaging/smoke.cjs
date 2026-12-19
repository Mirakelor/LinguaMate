const { _electron: electron, _android: android } = require("playwright-core");
const fs = require("node:fs");
const path = require("node:path");
const { tmpdir } = require("node:os");
const assert = require("node:assert/strict");
const windows = require("../tests/windows.cjs");

async function conversation(win) {
  win.setDefaultTimeout(30000);
  await win.getByLabel("My native language").selectOption("es");
  await win.getByLabel("I want to learn").selectOption("fr");
  await win.getByRole("button", { name: "Get started" }).click();
  await win.getByText("Offline demo").waitFor();
  await win.getByRole("button", { name: "Demo call" }).click();
  await win.getByRole("button", { name: "Play sample" }).click();
  await win.getByText("Sample feedback", { exact: false }).first().waitFor();
  await win.getByRole("button", { name: "End", exact: true }).click();
  console.log("Packaged service, bundled UI and demo conversation passed.");
}

async function phone() {
  const [device] = await android.devices();
  assert.ok(device, "Expected the CI Android emulator");
  try {
    const view = await device.webView({ pkg: "app.linguamate.mobile" }, { timeout: 75000 });
    const page = await view.page();
    await conversation(page);
    const more = page.getByRole("button", { name: "More", exact: true });
    if (await more.isVisible()) await more.click();
    await page.locator("aside").getByText("Settings").click();
    await page.getByText("Allow notifications").waitFor();
    await page.getByRole("heading", { name: "On this device", exact: true }).waitFor();
    assert.equal(await page.getByLabel("Learning language", { exact: true }).inputValue(), "fr");
    assert.equal(await page.getByLabel("Native language", { exact: true }).inputValue(), "es");
    console.log("Android settings and native bridge passed.");
  } finally {
    await device.close();
  }
}

(async () => {
  if (process.env.GITHUB_ACTIONS !== "true") throw Error("Run only on a hosted build machine");
  if (process.argv.includes("--android")) return phone();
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
    await conversation(win);
  } finally {
    await app.close();
    fs.rmSync(dir, { force: true, recursive: true, maxRetries: 5 });
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
