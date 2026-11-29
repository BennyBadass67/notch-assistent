const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('notch', {
  cmd: (t) => ipcRenderer.invoke('cmd', t), size: (h) => ipcRenderer.send('size', h), close: () => ipcRenderer.send('close'),
  fullClose: () => ipcRenderer.send('full:close'), fullOpen: () => ipcRenderer.send('full:open'), fullReady: () => ipcRenderer.send('full:ready'), lyrics: (a) => ipcRenderer.invoke('lyrics', a), media: (c) => ipcRenderer.send('media:cmd', c), suggest: (q) => ipcRenderer.invoke('suggest', q), open: () => ipcRenderer.send('open'), updAvail: () => ipcRenderer.invoke('update:avail'), updRun: () => ipcRenderer.invoke('update:run'), raise: () => ipcRenderer.send('raise'), interactive: (v) => ipcRenderer.send('interactive', v), tts: (t) => ipcRenderer.invoke('tts', t), ttsPieces: (t) => ipcRenderer.invoke('tts:pieces', t), ttsChunk: (t) => ipcRenderer.invoke('tts:chunk', t),
  reveal: (p) => ipcRenderer.send('reveal', p), openFile: (p) => ipcRenderer.send('openfile', p),
  on: (ch, fn) => ipcRenderer.on(ch, (_e, d) => fn(d)),
  settings: { eyesTest: () => ipcRenderer.invoke('settings:eyes-test'), localInstall: () => ipcRenderer.invoke('settings:local-install'), localOff: () => ipcRenderer.invoke('settings:local-off'), log: () => ipcRenderer.invoke('settings:log'), get: () => ipcRenderer.invoke('settings:get'), set: (p) => ipcRenderer.invoke('settings:set', p), update: () => ipcRenderer.invoke('settings:update'), aiTest: () => ipcRenderer.invoke('settings:ai-test'), ttsTest: () => ipcRenderer.invoke('settings:tts-test') },
});
