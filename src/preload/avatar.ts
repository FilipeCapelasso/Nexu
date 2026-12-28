import { contextBridge, ipcRenderer } from 'electron';
contextBridge.exposeInMainWorld('nexusAvatar', {
  state: () => ipcRenderer.invoke('nexus:request', 'state.get', undefined),
  onPush: (f: (m: unknown) => void) => { ipcRenderer.on('nexus:push', (_e, m) => f(m)); },
  onLife: (f: (l: unknown) => void) => { ipcRenderer.on('nexus:life', (_e, l) => f(l)); },
  onGaze: (f: (g: [number, number]) => void) => { ipcRenderer.on('nexus:gaze', (_e, g) => f(g)); },
  click: () => ipcRenderer.send('avatar:click'), menu: () => ipcRenderer.send('avatar:menu'),
  onCursor: (f: (p: [number, number] | null) => void) => { ipcRenderer.on('nexus:cursor', (_e, p) => f(p)); },
  hit: (on: boolean) => ipcRenderer.send('avatar:hit', on), press: (x: number, y: number) => ipcRenderer.send('avatar:press', [x, y]), drag: (on: boolean) => ipcRenderer.send('avatar:drag', on), wheel: (d: number) => ipcRenderer.send('avatar:wheel', d),
});
