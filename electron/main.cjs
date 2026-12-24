// Fenêtre de l'application Kanibal (Electron).
const { app, BrowserWindow } = require('electron');
const path = require('path');

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 720,
    backgroundColor: '#000000',
    autoHideMenuBar: true,
    title: 'Kanibal',
    icon: path.join(__dirname, 'icone.ico'),
    show: false,
    webPreferences: { contextIsolation: true, backgroundThrottling: false },
  });
  // KANIBAL_DEV=http://localhost:5173 pour développer avec rechargement automatique
  if (process.env.KANIBAL_DEV) win.loadURL(process.env.KANIBAL_DEV);
  else win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));

  win.once('ready-to-show', () => { win.maximize(); win.show(); });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

  win.webContents.on('before-input-event', (event, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') {
      win.setFullScreen(!win.isFullScreen());
      event.preventDefault();
    }
  });
}

app.whenReady().then(() => {
  // micro pour le chat vocal de proximité (jauge de voix)
  const { session } = require('electron');
  session.defaultSession.setPermissionRequestHandler((wc, permission, cb) => cb(permission === 'media' || permission === 'pointerLock'));
  session.defaultSession.setPermissionCheckHandler((wc, permission) => permission === 'media' || permission === 'pointerLock');
  createWindow();
});
app.on('window-all-closed', () => app.quit());
