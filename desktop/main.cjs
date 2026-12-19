const {
  app,
  BrowserWindow,
  session,
  ipcMain,
  dialog,
  screen,
  powerMonitor,
  Notification,
  desktopCapturer,
  shell,
  Menu,
} = require("electron");
const { spawn } = require("node:child_process");
const { randomBytes } = require("node:crypto");
const { createInterface } = require("node:readline");
const { once } = require("node:events");
const path = require("node:path");
const root = app.isPackaged ? process.resourcesPath : path.resolve(__dirname, "..");
const icon = path.join(root, app.isPackaged ? "dist" : "public", "icon.png");
const token = randomBytes(32).toString("hex");
const auth = { Authorization: "Bearer " + token };
let backend,
  origin,
  main,
  pet,
  quitting = false,
  checking = false,
  locked = false;
if (process.env.LM_TEST_DIR) app.setPath("userData", process.env.LM_TEST_DIR);
app.name = "LinguaMate";
app.commandLine.appendSwitch("lang", "en-US");
if (!app.requestSingleInstanceLock()) app.quit();
else app.whenReady().then(start).catch(fatal);
function fatal(err) {
  if (quitting) return;
  console.error(err);
  if (!process.env.LM_TEST_DIR) dialog.showErrorBox("LinguaMate", String(err));
  app.quit();
}
function show(page) {
  if (locked) return;
  main.show();
  main.focus();
  if (page) main.webContents.send("page", page);
}
async function post(action, data = {}) {
  const response = await fetch(origin + "/api/" + action, {
    method: "POST",
    headers: { ...auth, "content-type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!response.ok) throw Error("Request failed · " + action);
  return response.json();
}
function busy() {
  return (
    locked || powerMonitor.getSystemIdleState(300) !== "active" || main.isFullScreen() || main.isFocused()
  );
}
async function tick() {
  if (quitting || checking) return;
  checking = true;
  try {
    const { invite } = await post("tick", { busy: busy() });
    if (!invite) return;
    if (busy()) {
      await post("react", { id: invite.id, status: "ignored" });
      return;
    }
    pet.showInactive();
    if (invite.level >= 3 && Notification.isSupported()) {
      const note = new Notification({ icon, title: "Momo wants to chat", body: invite.text, silent: true });
      note.on("click", () => show("Companion"));
      note.show();
    }
    pet.webContents.send("invite", invite);
  } catch (err) {
    console.warn(err.message);
  } finally {
    checking = false;
  }
}
function windowFor(small) {
  const { x, y, width, height } = screen.getPrimaryDisplay().workArea;
  const win = new BrowserWindow({
    ...(small
      ? {
          width: 284,
          height: 342,
          x: x + width - 300,
          y: y + height - 356,
          frame: false,
          transparent: true,
          alwaysOnTop: true,
          resizable: false,
          hasShadow: false,
          skipTaskbar: true,
        }
      : {
          width: Math.min(1270, width),
          height: Math.min(842, height),
          minWidth: 890,
          minHeight: 630,
          backgroundColor: "#fbfaf6",
          titleBarStyle: process.platform === "darwin" ? "hiddenInset" : "default",
        }),
    icon,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", (e) => e.preventDefault());
  win.on("close", (e) => {
    if (!quitting) {
      e.preventDefault();
      win.hide();
    }
  });
  win.on("hide", () => win.webContents.send("pause"));
  return win;
}
async function start() {
  app.dock?.setIcon(icon);
  const keys = require("./device.cjs")(() => main);
  backend = spawn(
    app.isPackaged
      ? path.join(
          root,
          "service",
          process.platform === "win32" ? "linguamate-service.exe" : "linguamate-service",
        )
      : path.join(root, ".venv", process.platform === "win32" ? "Scripts/linguamate.exe" : "bin/linguamate"),
    [],
    {
      cwd: root,
      env: {
        ...process.env,
        ...keys,
        ...(app.isPackaged ? { LM_PACKAGED: "1", LM_UI: path.join(root, "dist") } : {}),
        LM_DATA: app.getPath("userData"),
        LM_TOKEN: token,
        ...(process.env.LM_TEST_DIR ? { MOSS_API_KEY: "" } : {}),
      },
      stdio: ["ignore", "pipe", "inherit"],
    },
  );
  backend.on("error", fatal);
  backend.on("exit", () =>
    fatal("The local service stopped. Restart LinguaMate and check your data folder permissions."),
  );
  [origin] = await once(createInterface({ input: backend.stdout }), "line");
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)) throw Error("Cannot reach the local service");
  for (let attempt = 0; attempt < 180; attempt++) {
    try {
      await post("state");
      break;
    } catch (e) {
      if (attempt === 179) throw e;
      await new Promise((r) => setTimeout(r, 100));
    }
  }
  const ses = session.defaultSession;
  ses.webRequest.onBeforeSendHeaders((details, done) => {
    const u = new URL(details.url);
    if (![origin, origin.replace("http:", "ws:")].includes(u.origin)) return done({ cancel: true });
    done({ requestHeaders: { ...details.requestHeaders, ...auth } });
  });
  ses.setPermissionRequestHandler((wc, perm, done) =>
    done(wc === main?.webContents && main.isVisible() && ["media", "display-capture"].includes(perm)),
  );
  ses.setPermissionCheckHandler(
    (wc, perm) => wc === main?.webContents && ["media", "display-capture"].includes(perm),
  );
  ses.setDisplayMediaRequestHandler(
    async (req, done) => {
      try {
        if (req.frame !== main.webContents.mainFrame) return done({});
        const sources = await desktopCapturer.getSources({
          types: ["screen", "window"],
          thumbnailSize: { width: 0, height: 0 },
        });
        const { response } = await dialog.showMessageBox(main, {
          message: req.audioRequested ? "Choose a screen and share system audio" : "Choose a screen to share",
          buttons: ["Cancel", ...sources.map((s) => s.name)],
          cancelId: 0,
          defaultId: 0,
        });
        done(
          response
            ? { video: sources[response - 1], ...(req.audioRequested ? { audio: "loopback" } : {}) }
            : {},
        );
      } catch {
        done({});
      }
    },
    { useSystemPicker: true },
  );
  main = windowFor(false);
  pet = windowFor(true);
  ipcMain.on("ready", () => pet.showInactive());
  ipcMain.on("show", (_, page) => show(page));
  ipcMain.on("pet", () => (pet.isVisible() ? pet.hide() : pet.showInactive()));
  ipcMain.on("quit", () => app.quit());
  ipcMain.on("article", (_, url) => {
    if (typeof url === "string" && url.startsWith("https://news.google.com/")) shell.openExternal(url);
  });
  app.on("activate", () => {
    if (!locked) show();
  });
  app.on("second-instance", () => show());
  let visibleBeforeLock = false;
  powerMonitor.on("lock-screen", () => {
    visibleBeforeLock = pet.isVisible();
    locked = true;
    main.hide();
    pet.hide();
    main.webContents.send("pause");
    pet.webContents.send("pause");
  });
  powerMonitor.on("unlock-screen", () => {
    locked = false;
    if (visibleBeforeLock) pet.showInactive();
  });
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      {
        label: "LinguaMate",
        submenu: [
          { label: "Open workspace", click: () => show() },
          {
            label: "Toggle desktop companion",
            click: () => (pet.isVisible() ? pet.hide() : pet.showInactive()),
          },
          { role: "quit" },
        ],
      },
      { role: "editMenu" },
      { role: "windowMenu" },
    ]),
  );
  await Promise.all([main.loadURL(origin), pet.loadURL(origin + "/#pet")]);
  if (!process.argv.includes("--background")) main.show();
  setInterval(tick, process.env.LM_TEST_DIR ? 1000 : 60000);
  setTimeout(tick, 4000);
}
app.on("before-quit", () => {
  quitting = true;
  backend?.kill();
});
