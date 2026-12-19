const { setTimeout: delay } = require("node:timers/promises");

// Either renderer may finish loading first, especially under a virtual display.
module.exports = async function windows(app, timeout = 18000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    const pages = app.windows().filter((w) => w.url().startsWith("http://127.0.0.1:"));
    const main = pages.find((w) => !w.url().includes("#pet"));
    const pet = pages.find((w) => w.url().includes("#pet"));
    if (main && pet) return { main, pet };
    await delay(100);
  }
  throw Error("The workspace and companion did not both finish loading");
};
