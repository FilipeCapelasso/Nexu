import { contextBridge, ipcRenderer } from 'electron';
contextBridge.exposeInMainWorld('nexusNotice', { onShow: (f: (m: { text: string; since: string }) => void) => { ipcRenderer.on('nexus:notice', (_e, m) => f(m)); } });
