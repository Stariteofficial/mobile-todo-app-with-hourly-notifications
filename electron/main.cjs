// Desktop (Windows and Mac) shell: runs the same web app, keeps running in the system tray
// so hourly reminders keep coming when the window is closed.
const { app, BrowserWindow, Tray, Menu, ipcMain, nativeImage, protocol, net, shell } = require("electron");
const path = require("path");
const { pathToFileURL } = require("url");

const DIST = path.join(__dirname, "..", "dist");
const ICON = path.join(__dirname, "..", "build-assets", "icon.png");

// Serve the app from app://local/ (a proper origin, so storage and sign-in persist reliably).
protocol.registerSchemesAsPrivileged([
  { scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } },
]);

let win = null;
let tray = null;
let quitting = false;

if (!app.requestSingleInstanceLock()) app.quit();
app.on("second-instance", () => show());
app.setAppUserModelId("com.dailytodo.app"); // needed for Windows notifications

function show() {
  if (!win) return createWindow();
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

function createWindow() {
  win = new BrowserWindow({
    width: 480, height: 820, minWidth: 360, minHeight: 500,
    title: "LumiTrack", icon: ICON, autoHideMenuBar: true,
    show: !process.argv.includes("--hidden"),
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      backgroundThrottling: false, // keep the reminder timer running while hidden
    },
  });
  win.loadURL("app://local/index.html");
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: "deny" }; });
  win.on("close", (e) => {
    if (!quitting) { e.preventDefault(); win.hide(); }
  });
}

app.whenReady().then(() => {
  protocol.handle("app", (req) => {
    const { pathname } = new URL(req.url);
    const file = path.normalize(path.join(DIST, decodeURIComponent(pathname)));
    if (!file.startsWith(DIST)) return new Response("Not found", { status: 404 });
    return net.fetch(pathToFileURL(file).toString());
  });

  createWindow();

  const traySize = process.platform === "darwin" ? 18 : 16; // Mac menu bar / Windows tray
  tray = new Tray(nativeImage.createFromPath(ICON).resize({ width: traySize, height: traySize }));
  tray.setToolTip("LumiTrack");
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: "Open LumiTrack", click: show },
    { type: "separator" },
    { label: "Quit", click: () => { quitting = true; app.quit(); } },
  ]));
  tray.on("click", show);
});

app.on("before-quit", () => { quitting = true; });
// Mac: clicking the Dock icon brings the window back.
app.on("activate", show);
app.on("window-all-closed", () => { /* stay in the tray */ });

ipcMain.on("show", show);
ipcMain.handle("get-start-at-login", () => app.getLoginItemSettings().openAtLogin);
ipcMain.handle("set-start-at-login", (_e, on) => {
  app.setLoginItemSettings({ openAtLogin: !!on, args: ["--hidden"] });
});
