const test = require("node:test");
const assert = require("node:assert/strict");
const os = require("node:os");
const path = require("node:path");
const fs = require("node:fs");
const configure = require("../desktop/device.cjs");

test("login toggle and secret storage with a fake OS and disposable files", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "linguamate-mock-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const calls = {},
    main = { webContents: {} };
  let login = false,
    secure = true;
  const electron = {
    app: {
      isPackaged: true,
      getPath: () => dir,
      getLoginItemSettings: () => ({ openAtLogin: login }),
      setLoginItemSettings: (v) => {
        login = v.openAtLogin;
      },
    },
    dialog: { showSaveDialog: async () => ({ filePath: path.join(dir, "save.json") }) },
    ipcMain: {
      handle: (action, fn) => {
        calls[action] = fn;
      },
    },
    safeStorage: {
      isEncryptionAvailable: () => secure,
      getSelectedStorageBackend: () => "mock",
      encryptString: (s) => Buffer.from(s).reverse(),
      decryptString: (b) => b.reverse().toString(),
    },
  };
  const call = (action, ...args) => calls[action]({ sender: main.webContents }, ...args);
  configure(() => main, electron);
  assert.throws(() => calls.keys({ sender: {} }, {}));
  assert.equal(call("login", true).login, true);
  assert.equal(call("login", false).login, false);
  const keys = { moss: "example", azure: "a-test", region: "eastasia" };
  call("keys", keys);
  assert.equal(configure(() => main, electron).MOSS_API_KEY, keys.moss);
  call("keys", null);
  assert.equal(call("device").hasKeys, false);
  secure = false;
  assert.throws(() => call("keys", keys));
  assert.equal(await call("saveFile", "LinguaMate.json", new Uint8Array([2])), true);
  assert.deepEqual([...fs.readFileSync(path.join(dir, "save.json"))], [2]);
});
