import { contextBridge, ipcRenderer } from 'electron';
contextBridge.exposeInMainWorld('nexusStudio', {
  onOrder: (f: (m: unknown) => void) => { ipcRenderer.on('studio:order', (_e, m) => f(m)); },
  tell: (m: unknown) => ipcRenderer.send('studio:tell', m),
  chunk: (b: Uint8Array) => ipcRenderer.send('studio:chunk', b),
});
