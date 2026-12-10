/* 智研 Research Desk — preload
 *
 * 只向渲染层暴露白名单能力。渲染层原有的 IOUtils / PathUtils / Zotero.File /
 * Zotero.Prefs / FilePicker / nsIClipboardHelper 调用，全部由 rd-shim.js
 * 桥接到这里，从而避免大规模改写 engine.js 与 workbench.js。
 */
const { contextBridge, ipcRenderer } = require("electron");

const invoke = (channel, ...args) => ipcRenderer.invoke(channel, ...args);

contextBridge.exposeInMainWorld("RDBridge", {
  /* 应用信息 */
  appInfo: () => invoke("rd:app:info"),

  /* 存储 */
  fs: {
    exists: (p) => invoke("rd:fs:exists", p),
    readText: (p) => invoke("rd:fs:readText", p),
    writeText: (p, content) => invoke("rd:fs:writeText", p, content),
    writeBytes: (p, bytes) => invoke("rd:fs:writeBytes", p, bytes),
    readBytes: (p, offset, length) => invoke("rd:fs:readBytes", p, offset, length),
    remove: (p, ignoreAbsent) => invoke("rd:fs:remove", p, ignoreAbsent),
    stat: (p) => invoke("rd:fs:stat", p),
    children: (d) => invoke("rd:fs:children", d)
  },

  /* 偏好设置 */
  prefs: {
    get: (key) => invoke("rd:prefs:get", key),
    set: (key, value) => invoke("rd:prefs:set", key, value)
  },

  /* 文献库 */
  library: {
    read: () => invoke("rd:library:read"),
    probe: () => invoke("rd:library:probe")
  },

  /* 对话框与系统 */
  chooseFile: (opts) => invoke("rd:dialog:chooseFile", opts),
  reveal: (p) => invoke("rd:shell:reveal", p),
  copyText: (text) => invoke("rd:clipboard:writeText", text),
  closeWindow: () => invoke("rd:window:close"),
  log: (msg) => invoke("rd:log", msg),

  /* XLSX 读取 */
  zipReadTexts: (filePath, names) => invoke("rd:zip:readTexts", filePath, names),

  /* 主进程请求关闭时回调渲染层，由它决定是否放行 */
  onCloseRequest: (fn) => {
    ipcRenderer.on("rd:close-request", () => {
      try {
        fn();
      } catch (e) {
        /* 渲染层异常不应阻塞关闭 */
      }
    });
  }
});
