const { contextBridge, ipcRenderer } = require("electron");
function on(channel, fn) {
  const listener = (_, value) => fn(value);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}
contextBridge.exposeInMainWorld("desktop", {
  device: () => ipcRenderer.invoke("device"),
  login: (enabled) => ipcRenderer.invoke("login", enabled),
  keys: (keys) => ipcRenderer.invoke("keys", keys),
  saveFile: (name, bytes) => ipcRenderer.invoke("saveFile", name, bytes),
  ready: () => ipcRenderer.send("ready"),
  show: (page) => ipcRenderer.send("show", page),
  pet: () => ipcRenderer.send("pet"),
  quit: () => ipcRenderer.send("quit"),
  article: (url) => ipcRenderer.send("article", url),
  onPage: (fn) => on("page", fn),
  onInvite: (fn) => on("invite", fn),
  onPause: (fn) => on("pause", fn),
});
