const { contextBridge } = require("electron");
contextBridge.exposeInMainWorld("hanaviDesktop", true);
