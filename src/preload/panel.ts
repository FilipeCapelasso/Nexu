import { contextBridge, ipcRenderer } from 'electron';
contextBridge.exposeInMainWorld('nexus', {
  request: (name: string, input?: unknown) => ipcRenderer.invoke('nexus:request', name, input),
  onPush: (f: (m: unknown) => void) => { const h = (_e: unknown, m: unknown) => f(m); ipcRenderer.on('nexus:push', h); return () => { ipcRenderer.removeListener('nexus:push', h); }; },
});
