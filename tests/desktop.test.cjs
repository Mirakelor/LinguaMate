const { test } = require("node:test");
const assert = require("node:assert/strict");
const { _electron: electron } = require("playwright-core");
const { mkdtempSync, rmSync } = require("node:fs");
const { tmpdir } = require("node:os");
const path = require("node:path");
test("desktop · simulated user journey", { timeout: 90000 }, async (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), "linguamate-test-"));
  const app = await electron.launch({
    args: [".", "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--mute-audio"],
    env: { ...process.env, LM_TEST_DIR: dir },
    timeout: 18000,
  });
  t.after(async () => {
    await app.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const errors = [];
  for (const page of app.windows()) page.on("pageerror", (e) => errors.push(e.message));
  await app.firstWindow();
  let w;
  for (let i = 0; i < 60; i++) {
    w = app.windows().find((p) => p.url().startsWith("http") && !p.url().includes("#pet"));
    if (w) break;
    await new Promise((r) => setTimeout(r, 200));
  }
  assert.ok(
    w,
    app
      .windows()
      .map((p) => p.url())
      .join(" "),
  );
  w.setDefaultTimeout(6000);
  const button = (name) => w.getByRole("button", { name, exact: true }).first();
  const click = (name) => button(name).click();
  const page = (name) => w.locator("aside button").filter({ hasText: name }).first().click();
  const check = (text) => w.getByText(text, { exact: false }).first().waitFor();
  const shot = async (name) => {
    if (process.env.LM_SHOTS)
      await w.screenshot({ scale: "css", path: path.join(process.env.LM_SHOTS, name + ".png") });
  };
  const begin = button("Get started");
  await begin.waitFor();
  assert.equal(await w.locator(".setup select").count(), 2);
  assert.equal(await w.locator(".setup").getByText(/voice/i).count(), 0);
  assert.ok(await begin.isDisabled());
  await shot("setup");
  await w.setViewportSize({ width: 390, height: 790 });
  assert.ok(await w.locator(".setup").evaluate((el) => el.scrollWidth <= el.clientWidth));
  await shot("setup-phone");
  await w.setViewportSize({ width: 890, height: 630 });
  assert.ok(await w.locator(".setup").evaluate((el) => el.scrollHeight <= el.clientHeight));
  await w.getByLabel("My native language").selectOption("fr");
  assert.ok(await begin.isDisabled());
  await w.getByLabel("I want to learn").selectOption("ja");
  await begin.click();
  await check("Hi, I'm Momo!");
  await w.reload();
  await w.getByTitle("Change language and level").filter({ hasText: "Japanese" }).waitFor();
  await page("Settings");
  assert.equal(await w.getByLabel("Native language").inputValue(), "fr");
  await w.getByLabel("Learning language").selectOption("en");
  await w.getByLabel("Voice", { exact: true }).selectOption("custom");
  await w.getByLabel("Custom voice ID").fill("example");
  await w.getByLabel("Voice", { exact: true }).selectOption({ label: "Nuannuan" });
  assert.equal(await w.getByLabel("Custom voice ID").count(), 0);
  await click("Save changes");
  await check("Saved");
  await w.reload();
  await page("Settings");
  assert.equal(
    await w.getByLabel("Voice", { exact: true }).locator("option:checked").textContent(),
    "Nuannuan",
  );
  await page("Companion");
  await w.setViewportSize({ width: 1250, height: 830 });
  await shot("home");
  await w.setViewportSize({ width: 390, height: 790 });
  assert.ok(await w.locator("main").evaluate((el) => el.scrollWidth <= el.clientWidth));
  await shot("phone");
  await click("More");
  assert.ok(await w.locator("aside").evaluate((el) => el.scrollWidth <= el.clientWidth));
  await page("Settings");
  await w.getByLabel("Native language").waitFor();
  assert.ok(await button("More").isVisible());
  await page("Companion");
  await w.setViewportSize({ width: 890, height: 630 });
  assert.ok(
    await w.evaluate(
      () => document.querySelector("main").scrollWidth <= document.querySelector("main").clientWidth,
    ),
  );
  await w.setViewportSize({ width: 1180, height: 790 });
  await click("Demo call");
  await click("Play sample");
  await check("I think I love music.");
  await check("Sample feedback");
  const translation = w.getByText("Sample translation", { exact: true });
  assert.equal(await translation.count(), 0);
  await w.locator(".turn.user").getByTitle("Show translation").first().click();
  await translation.first().waitFor();
  await w.getByTitle("Hide translation").first().click();
  assert.equal(await translation.count(), 0);
  await click("End");
  await w
    .locator(".word")
    .filter({ hasText: /^think$/i })
    .first()
    .click();
  await check("tip of your tongue");
  await w.locator(".modal [title=Save]").first().click();
  await w.locator(".modal [title=Close]").click();
  await shot("chat");
  await page("Library");
  await check("To have an opinion");
  await page("Review");
  await click("Reveal context");
  await click("Good");
  await check("No cards due");
  await page("Settings");
  await w.getByLabel("Name").fill("Lin");
  await w.getByTitle("Do not disturb").click();
  await w.getByLabel("Do not disturb").and(w.locator("input:checked")).waitFor();
  assert.equal(await w.getByLabel("Name").inputValue(), "Lin");
  await w.getByLabel("Follow interests", { exact: false }).check();
  await w.getByLabel("Send short clips", { exact: false }).check();
  await w.getByLabel("Weather city", { exact: false }).fill("Shanghai");
  await click("Save changes");
  await check("Saved");
  await w.getByTitle("Resume check-ins").click();
  await w.getByTitle("Do not disturb").waitFor();
  await w.getByTitle("Open-Meteo").filter({ hasText: "Shanghai" }).waitFor();
  await page("Memories");
  await check("music");
  await w.getByPlaceholder("What should Momo remember?").fill("Sample memory");
  await click("Add memory");
  await check("Sample memory");
  await page("Interests");
  await w.getByPlaceholder("What would you like to follow?").fill("Jazz");
  await click("Follow");
  await click("Refresh");
  await check("Sample story · Jazz");
  await page("Pronunciation");
  await w.getByPlaceholder("Enter a word or sentence").fill("think");
  await click("Practice");
  await click("Record");
  await button("Stop and score").waitFor();
  await w.waitForTimeout(900);
  await click("Stop and score");
  await check("Sample score");
  await w.locator(".modal [title=Close]").click();
  await page("Progress");
  await check("Latest 78");
  await check("Conversation recaps");
  await check("Sound history");
  await w.locator(".recap").first().waitFor();
  await shot("progress");
  await page("Settings");
  await click("Erase profile");
  assert.ok(await button("Erase permanently").isDisabled());
  await click("Cancel");
  await page("History");
  await w.getByPlaceholder("Search messages").fill("music");
  await check("I think I love music.");
  await page("Companion");
  await check("Lin");
  await w.getByPlaceholder("Message Momo…").fill("I like running");
  await w.locator("[title=Send]").click();
  await check("I like running");
  await w.locator("[title=Interpret]").click();
  await click("Play sample");
  await check("I think I like music.");
  const pet = app.windows().find((p) => p.url().includes("#pet"));
  assert.ok(pet);
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()
      .find((w) => !w.webContents.getURL().includes("#pet"))
      .close(),
  );
  await button("Demo call").waitFor({ state: "attached" });
  await pet.locator('button[title="Open LinguaMate"]').click();
  await w.waitForFunction(() => !document.hidden);
  assert.deepEqual(errors, []);
});

test("background invitation and simulated MOSS media frames", { timeout: 60000 }, async (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), "linguamate-test-"));
  const app = await electron.launch({
    args: [".", "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--mute-audio"],
    env: { ...process.env, LM_TEST_DIR: dir },
    timeout: 18000,
  });
  t.after(async () => {
    await app.close();
    rmSync(dir, { recursive: true, force: true });
  });
  await app.firstWindow();
  const until = async (fn) => {
    for (let i = 0; i < 100; i++) {
      if (await fn()) return;
      await new Promise((r) => setTimeout(r, 80));
    }
    assert.fail("timeout " + fn);
  };
  await until(() => app.windows().find((w) => w.url().includes("#pet")));
  const pet = app.windows().find((w) => w.url().includes("#pet")),
    main = app.windows().find((w) => !w.url().includes("#pet"));
  main.setDefaultTimeout(7000);
  await main.getByLabel("My native language").selectOption("zh");
  await main.getByLabel("I want to learn").selectOption("en");
  await main.getByRole("button", { name: "Get started" }).click();
  await main.getByText("Hi, I'm Momo!").waitFor();
  await main.evaluate(async () => {
    const call = async (a, b) =>
      fetch("/api/" + a, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(b),
      });
    await call("prefs", { proactive: 2, start: 0, end: 24 });
    await call("memory", {
      text: "concert",
      category: "Follow-up",
      when: new Date(Date.now() - 30000).toISOString(),
    });
  });
  await app.evaluate(({ BrowserWindow, powerMonitor }) => {
    powerMonitor.getSystemIdleState = () => "active";
    BrowserWindow.getAllWindows()
      .find((w) => !w.webContents.getURL().includes("#pet"))
      .close();
  });
  await pet
    .locator(".bubble")
    .getByText(/concert/)
    .click({ timeout: 9000 });
  await main.locator(".thread").getByRole("button", { name: "Chat", exact: true }).click();
  await main
    .getByText(/concert/)
    .first()
    .waitFor();
  // Exercise real renderer paths, replacing only its remote wire and the service status.
  const s = await main.evaluate(async () =>
    (
      await fetch("/api/state", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      })
    ).json(),
  );
  await main.route("**/api/state", async (route) => {
    await route.fulfill({ json: { ...s, demo: false } });
  });
  let proxy,
    frames = [],
    commands = [];
  await main.routeWebSocket("**/live", (socket) => {
    proxy = socket;
    socket.onMessage((data) => {
      if (typeof data !== "string") frames.push(data);
      else {
        const event = JSON.parse(data);
        commands.push(event);
        if (event.session)
          socket.send(
            JSON.stringify({
              action: "ready",
              video: { codec: "vp8", max_long_side: 640, fps: 5, bitrate_kbps: 420 },
            }),
          );
      }
    });
  });
  await main.reload();
  await main.getByRole("button", { name: "Start a call" }).click();
  await until(() => frames.some((f) => f.length === 641 && f[0] === 0));
  await main.getByTitle("Mute", { exact: true }).click();
  await main.getByText("Mic muted", { exact: false }).waitFor();
  await main.getByTitle("Unmute", { exact: true }).click();
  const send = (action, data) => proxy.send(JSON.stringify({ action, data }));
  const id = { run_id: "1", turn_id: "t" };
  send("response.audio.context", { ...id, chunk_id: "c" });
  proxy.send(Buffer.alloc(9600));
  send("response.audio.done", id);
  await until(() => commands.find((e) => e.action === "playback.completed"));
  assert.ok(commands.find((e) => e.action === "playback.chunk.completed" && e.chunk_id === "c"));
  send("response.audio.context", { ...id, run_id: "2", chunk_id: "d" });
  proxy.send(Buffer.alloc(96000));
  send("response.audio.stop", { ...id, run_id: "2" });
  await until(() => commands.find((e) => e.action === "playback.stopped"));
  assert.ok(!commands.find((e) => e.chunk_id === "d"));
  await main.locator("[title=Camera]").click();
  await until(() => frames.find((f) => f[0] === 5));
  const key = frames.find((f) => f[0] === 5);
  assert.equal(key[9], 1);
  assert.ok(key.readBigUInt64LE(1) > 0n);
  await main.getByText("Stop sharing").click();
  await until(() => commands.some((e) => e.action === "video.state" && !e.enabled));
  // A generated screen + audio stream, never capture the actual desktop.
  await main.evaluate(() => {
    navigator.mediaDevices.getDisplayMedia = async () =>
      navigator.mediaDevices.getUserMedia({ video: true, audio: true });
  });
  await main.getByTitle("Share screen with audio").click();
  await until(() => frames.find((f) => f[0] === 6));
  await until(() => frames.find((f) => f[0] === 7));
  assert.ok(commands.find((e) => e.action === "video.state" && e.source === "screen" && e.audio));
  assert.equal(frames.find((f) => f[0] === 7).length, 649);
  await main.getByText("Stop sharing").click();
  await main.getByTitle("Mute", { exact: true }).click();
  const firstWire = proxy;
  await firstWire.close({ code: 1011, reason: "Simulated interruption" });
  await until(() => proxy !== firstWire);
  await main.getByTitle("Unmute", { exact: true }).waitFor();
  assert.equal(commands.filter((e) => e.session).length, 2);
  assert.equal(commands.filter((e) => e.session)[1].opening, "");
  await main.getByText("End", { exact: true }).click();
  await until(() => commands.some((e) => e.action === "session.close"));
});
