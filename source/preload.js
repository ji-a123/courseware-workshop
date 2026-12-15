// 课件作坊 · 预加载脚本
// 只向页面暴露最小的桌面能力：读写设置、选文件夹、打开文件夹。
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('kejianDesktop', {
  isDesktop: true,
  getSettings: () => ipcRenderer.sendSync('dz:get-settings'),
  setSettings: (patch) => ipcRenderer.sendSync('dz:set-settings', patch),
  pickFolder: () => ipcRenderer.invoke('dz:pick-folder'),
  openPath: (p) => ipcRenderer.invoke('dz:open-path', p),
  info: () => ipcRenderer.sendSync('dz:info')
});