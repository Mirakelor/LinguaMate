const fs = require("node:fs");
const path = require("node:path");

function configureDevice(mainWindow, { app, dialog, ipcMain, safeStorage } = require("electron")) {
  const packaged = app.isPackaged && !process.env.LM_TEST_DIR;
  const linux = process.platform === "linux";
  const startup = path.join(app.getPath("appData"), "autostart", "linguamate.desktop");
  const executable = process.env.APPIMAGE || process.execPath;
  const file = path.join(app.getPath("userData"), "service-keys");
  const secure = () =>
    packaged &&
    safeStorage.isEncryptionAvailable() &&
    (!linux || safeStorage.getSelectedStorageBackend() !== "basic_text");
  const settings = () => ({
    packaged,
    loginSupported: packaged,
    secure: secure(),
    hasKeys: fs.existsSync(file),
    login:
      packaged &&
      (linux ? fs.existsSync(startup) : app.getLoginItemSettings({ args: ["--background"] }).openAtLogin),
  });
  function handle(action, callback) {
    ipcMain.handle(action, (event, ...args) => {
      if (event.sender !== mainWindow()?.webContents) throw Error("Unavailable outside the workspace");
      return callback(...args);
    });
  }
  handle("device", settings);
  handle("login", (enabled) => {
    if (!packaged || typeof enabled !== "boolean") throw Error("Available in installed builds only");
    if (linux) {
      if (enabled) {
        fs.mkdirSync(path.dirname(startup), { recursive: true });
        const quoted = executable.replace(/["\\$`]/g, (value) => "\\" + value).replace(/%/g, "%%");
        fs.writeFileSync(
          startup,
          '[Desktop Entry]\nType=Application\nName=LinguaMate\nExec="' + quoted + '" --background\n',
          { mode: 0o600 },
        );
      } else fs.rmSync(startup, { force: true });
    } else app.setLoginItemSettings({ openAtLogin: enabled, args: ["--background"] });
    return settings();
  });
  handle("keys", (keys) => {
    if (!secure()) throw Error("Secure storage is unavailable");
    if (!keys) {
      fs.rmSync(file, { force: true });
      return;
    }
    if (
      !keys.moss ||
      ![keys.moss, keys.azure, keys.region].every(
        (v) => typeof v === "string" && v.length <= 1024 && !/[\x00-\x1f]/.test(v),
      ) ||
      !/^[a-z0-9-]+$/i.test(keys.region)
    )
      throw Error("Check your keys and region");
    const encoded = safeStorage.encryptString(JSON.stringify(keys));
    fs.writeFileSync(file + ".new", encoded, { mode: 0o600 });
    fs.renameSync(file + ".new", file);
  });
  handle("saveFile", async (name, bytes) => {
    if (!["LinguaMate.lmbackup", "LinguaMate.json"].includes(name) || !(bytes instanceof Uint8Array))
      throw Error("Invalid file");
    const out = await dialog.showSaveDialog(mainWindow(), { defaultPath: name });
    if (out.canceled || !out.filePath) return false;
    await fs.promises.writeFile(out.filePath, bytes, { mode: 0o600 });
    return true;
  });
  if (!packaged || !fs.existsSync(file)) return {};
  if (!secure()) throw Error("Unlock your system keyring to open LinguaMate.");
  const { moss, azure, region } = JSON.parse(safeStorage.decryptString(fs.readFileSync(file)));
  return { MOSS_API_KEY: moss, AZURE_SPEECH_KEY: azure, AZURE_SPEECH_REGION: region };
}
module.exports = configureDevice;
