const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('synchat', {
  getMyId: () => ipcRenderer.invoke('get-my-id'),
  getDevices: () => ipcRenderer.invoke('get-devices'),
  addDevice: (deviceId, name) => ipcRenderer.invoke('add-device', { deviceId, name }),
  getFolderPath: (deviceId) => ipcRenderer.invoke('get-folder-path', deviceId),
  sendFiles: (deviceId, files) => ipcRenderer.invoke('send-files', { deviceId, files }),
  pickFiles: () => ipcRenderer.invoke('pick-files'),
  openFolder: (deviceId) => ipcRenderer.invoke('open-folder', deviceId),
  listChatFiles: (deviceId) => ipcRenderer.invoke('list-chat-files', deviceId),
  getConnections: () => ipcRenderer.invoke('get-connections'),
  onEngineStatus: (cb) => ipcRenderer.on('engine-status', (e, v) => cb(v)),
  onItemFinished: (cb) => ipcRenderer.on('item-finished', (e, v) => cb(v)),
  onSyncthingDown: (cb) => ipcRenderer.on('syncthing-down', () => cb()),
});
