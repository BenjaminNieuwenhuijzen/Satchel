const { app, BrowserWindow, Menu, shell } = require('electron');
const fs = require('fs');
const path = require('path');

// Overschrijft nooit een bestaand bestand: "naam.zip" wordt dan "naam (2).zip".
function freePath(dir, name) {
  const { name: base, ext } = path.parse(name);
  let target = path.join(dir, name);
  for (let n = 2; fs.existsSync(target); n++) target = path.join(dir, `${base} (${n})${ext}`);
  return target;
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1100,
    height: 760,
    minWidth: 820,
    minHeight: 640,
    title: 'Satchel',
    backgroundColor: '#f6f1e9',
    show: false,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  win.once('ready-to-show', () => win.show());
  win.loadFile(path.join(__dirname, 'gui', 'index.html'));

  // Het venster toont alleen de app zelf. E-maillinks gaan naar het mailprogramma van Windows.
  win.webContents.on('will-navigate', (event, url) => {
    event.preventDefault();
    if (url.startsWith('mailto:')) shell.openExternal(url);
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

  // Het pakket komt zonder tussenvenster in Downloads; daarna wordt het in de Verkenner getoond,
  // zodat het direct als bijlage te verslepen is.
  win.webContents.session.on('will-download', (event, item) => {
    const target = freePath(app.getPath('downloads'), item.getFilename());
    item.setSavePath(target);
    item.once('done', (doneEvent, state) => {
      if (state === 'completed') shell.showItemInFolder(target);
    });
  });
}

Menu.setApplicationMenu(null);
app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());
