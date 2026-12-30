const { app, BrowserWindow, ipcMain, dialog, shell, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const http = require('http');
const { spawn } = require('child_process');

const GUI_PORT = 18384;
const API_KEY = 'synchat-local-apikey-2026';
const API_BASE = `http://127.0.0.1:${GUI_PORT}`;

let mainWindow = null;
let syncthingProc = null;
let eventPollTimer = null;
let eventSince = 0;
let ready = false;

const userData = () => app.getPath('userData');
const stateFile = () => path.join(userData(), 'synchat-state.json');

function loadState() {
  try {
    return JSON.parse(fs.readFileSync(stateFile(), 'utf8'));
  } catch (e) {
    return { aliases: {}, chatFolders: {} };
  }
}
function saveState(s) {
  fs.mkdirSync(userData(), { recursive: true });
  fs.writeFileSync(stateFile(), JSON.stringify(s, null, 2));
}

function log(...args) {
  console.log('[SynChat]', ...args);
}

function httpApi(method, endpoint, body) {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const req = http.request(
      `${API_BASE}${endpoint}`,
      {
        method,
        headers: {
          'X-API-Key': API_KEY,
          'Content-Type': 'application/json',
          ...(payload ? { 'Content-Length': Buffer.byteLength(payload) } : {}),
        },
      },
      (res) => {
        let data = '';
        res.on('data', (c) => (data += c));
        res.on('end', () => {
          if (res.statusCode >= 200 && res.statusCode < 300) {
            try {
              resolve(data ? JSON.parse(data) : null);
            } catch (e) {
              resolve(data);
            }
          } else {
            reject(new Error(`HTTP ${res.statusCode}: ${data}`));
          }
        });
      }
    );
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

async function waitForSyncthing(timeoutMs = 30000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      await httpApi('GET', '/rest/system/status');
      return true;
    } catch (e) {
      await new Promise((r) => setTimeout(r, 400));
    }
  }
  return false;
}

function getSyncthingExe() {
  // 打包后 exe 位于 asar 外的 resources/bin/，开发环境在 __dirname/bin/
  const exe = app.isPackaged
    ? path.join(process.resourcesPath, 'bin', 'syncthing.exe')
    : path.join(__dirname, 'bin', 'syncthing.exe');
  return exe;
}

function startSyncthing() {
  const exe = getSyncthingExe();
  const stHome = path.join(userData(), 'syncthing-home');
  fs.mkdirSync(stHome, { recursive: true });

  if (!fs.existsSync(exe)) {
    log('Syncthing 可执行文件缺失:', exe);
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('engine-status', { ready: false, error: '引擎文件缺失' });
    }
    return;
  }

  const args = [
    '--no-browser',
    `--gui-address=127.0.0.1:${GUI_PORT}`,
    `--gui-apikey=${API_KEY}`,
    `--home=${stHome}`,
    '--logflags=0',
  ];

  log('启动 Syncthing:', exe);
  try {
    syncthingProc = spawn(exe, args, {
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch (e) {
    log('spawn 异常:', e.message);
    return;
  }
  // 捕获底层 spawn 错误（ENOENT 等），避免未捕获异常弹窗
  syncthingProc.on('error', (err) => {
    log('Syncthing spawn 错误:', err.message);
    if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.webContents.isDestroyed()) {
      mainWindow.webContents.send('engine-status', { ready: false, error: err.message });
    }
  });
  syncthingProc.stdout.on('data', (d) => log('ST:', d.toString().trim()));
  syncthingProc.stderr.on('data', (d) => log('ST-ERR:', d.toString().trim()));
  syncthingProc.on('exit', (code) => {
    log('Syncthing 退出, code=', code);
    if (ready && mainWindow && !mainWindow.isDestroyed() && !mainWindow.webContents.isDestroyed()) {
      mainWindow.webContents.send('syncthing-down');
    }
  });
}

function ensureChatFolder(state, deviceId) {
  const folders = state.chatFolders || {};
  if (folders[deviceId]) return folders[deviceId];
  const short = deviceId.slice(0, 7).toUpperCase();
  const folderId = `chat-${short}`;
  folders[deviceId] = folderId;
  state.chatFolders = folders;
  saveState(state);
  return folderId;
}

async function pollEvents() {
  try {
    const events = await httpApi('GET', `/rest/events?since=${eventSince}`);
    for (const ev of events || []) {
      eventSince = Math.max(eventSince, ev.id || 0);
      if (ev.type === 'ItemFinished' && ev.data) {
        const folder = ev.data.folder;
        const item = ev.data.item || '';
        const state = loadState();
        const deviceId = Object.keys(state.chatFolders || {}).find(
          (id) => state.chatFolders[id] === folder
        );
        if (deviceId && mainWindow) {
          mainWindow.webContents.send('item-finished', {
            deviceId,
            item: path.basename(item),
            error: ev.data.error || null,
          });
        }
      }
    }
  } catch (e) {
    // 静默，等待下次轮询
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1080,
    height: 720,
    minWidth: 860,
    minHeight: 600,
    title: 'SynChat - 跨设备文件传输',
    backgroundColor: '#1e1e24',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true,
    },
  });
  Menu.setApplicationMenu(null);
  mainWindow.loadFile(path.join(__dirname, 'src', 'index.html'));
}

app.whenReady().then(async () => {
  createWindow();
  startSyncthing();
  const ok = await waitForSyncthing();
  ready = ok;
  log('Syncthing 就绪:', ok);
  if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.webContents.isDestroyed()) {
    mainWindow.webContents.send('engine-status', { ready: ok });
  }
  eventPollTimer = setInterval(pollEvents, 1000);

  // 自测模式：SYNCHAT_SELFTEST=1 时验证端到端链路并写出报告后退出
  if (process.env.SYNCHAT_SELFTEST === '1') {
    setTimeout(async () => {
      const report = { startedAt: new Date().toISOString() };
      try {
        report.engineReady = ok;
        report.myId = (await httpApi('GET', '/rest/system/status')).myID;
        report.devices = (await httpApi('GET', '/rest/config/devices')).length;
        report.folders = (await httpApi('GET', '/rest/config/folders')).length;
        const html = fs.readFileSync(path.join(__dirname, 'src', 'index.html'), 'utf8');
        report.uiLoaded = html.includes('id="deviceList"') && html.includes('id="dropZone"');
        report.rendererJs = fs.existsSync(path.join(__dirname, 'src', 'renderer.js'));
        try {
          report.myIdShown = await mainWindow.webContents.executeJavaScript(
            "document.getElementById('myIdValue').textContent"
          );
        } catch (e) {
          report.myIdShownError = e.message;
        }
      } catch (e) {
        report.error = e.message;
      }
      report.finishedAt = new Date().toISOString();
      fs.writeFileSync(
        path.join(userData(), 'selftest-result.json'),
        JSON.stringify(report, null, 2)
      );
      app.quit();
    }, 4000);
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (eventPollTimer) clearInterval(eventPollTimer);
  if (syncthingProc && !syncthingProc.killed) syncthingProc.kill();
  if (process.platform !== 'darwin') app.quit();
});

ipcMain.handle('get-my-id', async () => {
  // 界面可能在 Syncthing 尚未监听 18384 时发起请求，先等引擎就绪
  await waitForSyncthing(15000);
  const s = await httpApi('GET', '/rest/system/status');
  return s.myID;
});

ipcMain.handle('get-devices', async () => {
  await waitForSyncthing(15000);
  const [config, connections, status] = await Promise.all([
    httpApi('GET', '/rest/config/devices'),
    httpApi('GET', '/rest/system/connections'),
    httpApi('GET', '/rest/system/status'),
  ]);
  const myID = status.myID;
  const state = loadState();
  const conns = connections.connections || {};

  const result = (config || [])
    .filter((d) => d.deviceID !== myID)
    .map((d) => {
      const c = conns[d.deviceID] || {};
      return {
        id: d.deviceID,
        name: (state.aliases || {})[d.deviceID] || d.name || d.deviceID.slice(0, 7),
        connected: !!c.connected,
        type: c.type || '',
        address: (c.addresses && c.addresses[0]) || '',
        folderId: ensureChatFolder(state, d.deviceID),
        syncthingName: d.name || '',
      };
    });
  saveState(state);
  return result;
});

ipcMain.handle('add-device', async (event, { deviceId, name }) => {
  deviceId = (deviceId || '').trim();
  name = (name || '').trim();
  if (!deviceId) throw new Error('设备 ID 不能为空');

  const state = loadState();
  const folderId = ensureChatFolder(state, deviceId);
  state.aliases = state.aliases || {};
  state.aliases[deviceId] = name || deviceId.slice(0, 7);
  saveState(state);

  const device = {
    deviceID: deviceId,
    name: state.aliases[deviceId],
    addresses: ['dynamic'],
    introducer: false,
    paused: false,
  };
  try {
    await httpApi('POST', '/rest/config/devices', device);
  } catch (e) {
    log('添加设备到 Syncthing 失败(可能已存在):', e.message);
  }

  const folderPath = path.join(userData(), 'chat-files', folderId);
  fs.mkdirSync(folderPath, { recursive: true });
  const folder = {
    id: folderId,
    label: `SynChat-${state.aliases[deviceId]}`,
    path: folderPath,
    type: 'sendreceive',
    devices: [{ deviceID: deviceId }],
    rescanIntervalS: 10,
    fsWatcherEnabled: true,
    fsWatcherDelayS: 2,
    paused: false,
  };
  try {
    await httpApi('POST', '/rest/config/folders', folder);
  } catch (e) {
    log('创建共享文件夹失败(可能已存在):', e.message);
  }
  return { folderId, folderPath };
});

ipcMain.handle('get-folder-path', async (event, deviceId) => {
  const state = loadState();
  const folderId = ensureChatFolder(state, deviceId);
  return path.join(userData(), 'chat-files', folderId);
});

ipcMain.handle('send-files', async (event, { deviceId, files }) => {
  const state = loadState();
  const folderId = ensureChatFolder(state, deviceId);
  const folderPath = path.join(userData(), 'chat-files', folderId);
  fs.mkdirSync(folderPath, { recursive: true });

  const results = [];
  for (const file of files) {
    const dest = path.join(folderPath, path.basename(file));
    try {
      fs.copyFileSync(file, dest);
      results.push({ name: path.basename(file), ok: true });
    } catch (e) {
      results.push({ name: path.basename(file), ok: false, error: e.message });
    }
  }
  try {
    await httpApi('POST', `/rest/folder/${folderId}/scan`);
  } catch (e) {}
  return results;
});

ipcMain.handle('pick-files', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openFile', 'multiSelections'],
    title: '选择要发送的文件',
  });
  return result.canceled ? [] : result.filePaths;
});

ipcMain.handle('open-folder', async (event, deviceId) => {
  const state = loadState();
  const folderId = ensureChatFolder(state, deviceId);
  const folderPath = path.join(userData(), 'chat-files', folderId);
  fs.mkdirSync(folderPath, { recursive: true });
  shell.showItemInFolder(path.join(folderPath, '.'));
  shell.openPath(folderPath);
});

ipcMain.handle('list-chat-files', async (event, deviceId) => {
  const state = loadState();
  const folderId = ensureChatFolder(state, deviceId);
  const folderPath = path.join(userData(), 'chat-files', folderId);
  if (!fs.existsSync(folderPath)) return [];
  return fs
    .readdirSync(folderPath)
    .filter((f) => !f.startsWith('.'))
    .map((f) => {
      const stat = fs.statSync(path.join(folderPath, f));
      return { name: f, size: stat.size, mtime: stat.mtimeMs };
    })
    .sort((a, b) => b.mtime - a.mtime);
});

ipcMain.handle('get-connections', async () => {
  const c = await httpApi('GET', '/rest/system/connections');
  return c.connections || {};
});
