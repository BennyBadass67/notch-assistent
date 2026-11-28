const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('notch', {
  cmd: (t) => ipcRenderer.invoke('cmd', t), size: (h) => ipcRenderer.send('size', h), close: () => ipcRenderer.send('close'),
  reveal: (p) => ipcRenderer.send('reveal', p), openFile: (p) => ipcRenderer.send('openfile', p),
  on: (ch, fn) => ipcRenderer.on(ch, (_e, d) => fn(d)),
});
