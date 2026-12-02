const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('sahlDesktop', {
  isDesktopApp: true,
  platform: process.platform,
});
