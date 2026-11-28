const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('notch', {
  cmd: (t) => ipcRenderer.invoke('cmd', t), size: (h) => ipcRenderer.send('size', h), close: () => ipcRenderer.send('close'),
  interactive: (v) => ipcRenderer.send('interactive', v), tts: (t) => ipcRenderer.invoke('tts', t),
  reveal: (p) => ipcRenderer.send('reveal', p), openFile: (p) => ipcRenderer.send('openfile', p),
  on: (ch, fn) => ipcRenderer.on(ch, (_e, d) => fn(d)),
  settings: { get: () => ipcRenderer.invoke('settings:get'), set: (p) => ipcRenderer.invoke('settings:set', p), update: () => ipcRenderer.invoke('settings:update'), aiTest: () => ipcRenderer.invoke('settings:ai-test'), ttsTest: () => ipcRenderer.invoke('settings:tts-test') },
});
