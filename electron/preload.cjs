const { contextBridge, ipcRenderer, webUtils } = require('electron');
contextBridge.exposeInMainWorld('studio', {
  openVideo: () => ipcRenderer.invoke('video:open'),
  importDropped: file => ipcRenderer.invoke('video:fromPath', webUtils.getPathForFile(file)),
  relinkVideo: () => ipcRenderer.invoke('video:relink'),
  makeProxy: () => ipcRenderer.invoke('video:proxy'),
  probeVideo: () => ipcRenderer.invoke('video:probe'),
  openProject: () => ipcRenderer.invoke('project:open'),
  saveProject: (project, path) => ipcRenderer.invoke('project:save', project, path),
  autoSave: project => ipcRenderer.invoke('project:autosave', project),
  recover: () => ipcRenderer.invoke('project:recover'),
  exportVideo: options => ipcRenderer.invoke('export:video', options),
  exportBundle: project => ipcRenderer.invoke('export:bundle', project),
  exportBundleFromOutput: () => ipcRenderer.invoke('export:bundleFromOutput'),
  cancelJob: () => ipcRenderer.invoke('job:cancel'),
  toggleFullscreen: () => ipcRenderer.invoke('window:fullscreen'),
  exitFullscreen: () => ipcRenderer.invoke('window:exitFullscreen'),
  onEscape: callback => { const fn = () => callback(); ipcRenderer.on('window:escape', fn); return () => ipcRenderer.removeListener('window:escape', fn); },
  reveal: path => ipcRenderer.invoke('file:reveal', path),
  openFile: path => ipcRenderer.invoke('file:open', path),
  confirmSwitch: () => ipcRenderer.invoke('project:confirmSwitch'),
  onProgress: callback => { const fn = (_event, data) => callback(data); ipcRenderer.on('job:progress', fn); return () => ipcRenderer.removeListener('job:progress', fn); },
  onVideoMetadata: callback => { const fn = (_event, data) => callback(data); ipcRenderer.on('video:metadata', fn); return () => ipcRenderer.removeListener('video:metadata', fn); }
});
