'use strict';

const { contextBridge, ipcRenderer } = require('electron');

function on(channel, handler) {
  const listener = (_event, payload) => handler(payload);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

contextBridge.exposeInMainWorld('perch', {
  getSettings: () => ipcRenderer.invoke('settings:get'),
  patchSettings: (patch) => ipcRenderer.invoke('settings:patch', patch),

  dragBegin: () => ipcRenderer.send('window:drag-begin'),
  dragMove: () => ipcRenderer.send('window:drag-move'),
  dragEnd: () => ipcRenderer.send('window:drag-end'),

  setIgnoreMouse: (ignore) => ipcRenderer.send('window:ignore-mouse', !!ignore),
  setHitRect: (rect) => ipcRenderer.send('window:hit-rect', rect),
  popupMenu: () => ipcRenderer.send('menu:popup'),
  openRouting: () => ipcRenderer.invoke('open-routing'),

  onInit: (handler) => on('init', handler),
  onSettings: (handler) => on('settings', handler),
  onTrace: (handler) => on('trace', handler),
  onToday: (handler) => on('today', handler),
  onQuotas: (handler) => on('quotas', handler),
  testGateway: (url) => ipcRenderer.invoke('gateway:test', url),
  /* 非核心图标按需取：主进程读 assets/icons/<name>.{svg,png}（名称白名单在 lib/icons.cjs） */
  getIcon: (name) => ipcRenderer.invoke('perch:get-icon', name),
  onSight: (handler) => on('sight', handler),
  onPointer: (handler) => on('pointer', handler),
  onSnap: (handler) => on('snap', handler),
  onOpenPanel: (handler) => on('open-panel', handler),
  onDrag: (handler) => on('drag', handler),
});
