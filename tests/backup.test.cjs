const { test } = require("node:test");
const assert = require("node:assert/strict");
test("encrypted archive round trip, wrong password and damaged file", async () => {
  const { seal, unseal } = await import("../ui/backup.ts");
  const text = new TextEncoder().encode('{"format":"LinguaMate"}');
  const pass = "a sample password for tests";
  const backup = await seal(text, pass);
  assert.notDeepEqual(backup, await seal(text, pass));
  assert.deepEqual(await unseal(backup, pass), { format: "LinguaMate" });
  await assert.rejects(unseal(backup, "wrong password"));
  backup[49] ^= 1;
  await assert.rejects(unseal(backup, pass));
});
