const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("desktop", {
  show: () => ipcRenderer.send("show"),
  getStartAtLogin: () => ipcRenderer.invoke("get-start-at-login"),
  setStartAtLogin: (on) => ipcRenderer.invoke("set-start-at-login", on),
});
