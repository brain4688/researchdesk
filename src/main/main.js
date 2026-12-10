/* 智研 Research Desk — 主进程
 *
 * 承接插件版 bootstrap.js 的职责：窗口生命周期、菜单、以及渲染层所需的全部系统能力。
 * 渲染层通过 preload 暴露的 RDBridge 访问这些能力，不直接接触 Node。
 */
const { app, BrowserWindow, ipcMain, dialog, shell, clipboard, Menu } = require("electron");
const path = require("node:path");
const fs = require("node:fs/promises");

const storage = require("./storage");
const library = require("./library");
const zapi = require("./zotero-api");

let mainWindow = null;
let allowClose = false;
let migrationReport = null;

/* ── 窗口 ──────────────────────────────────────────────────────────────── */

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1240,
    height: 840,
    minWidth: 900,
    minHeight: 620,
    title: "智研 · 文献研究工作台",
    backgroundColor: "#ffffff",
    autoHideMenuBar: true,
    /* 打包时未嵌入可执行文件图标（受 Windows 符号链接权限限制），
       因此在运行时为窗口设置图标，标题栏与任务栏仍会显示「研」字标识。 */
    icon: path.join(__dirname, "..", "renderer", "icon.png"),
    webPreferences: {
      preload: path.join(__dirname, "..", "preload", "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  mainWindow.loadFile(path.join(__dirname, "..", "renderer", "index.html"));

  // 关闭前交由渲染层决定（它负责保存未落盘的笔记）。
  mainWindow.on("close", (e) => {
    if (allowClose) {
      allowClose = false;
      return;
    }
    e.preventDefault();
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send("rd:close-request");
    }
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

function buildMenu() {
  const template = [
    {
      label: "文件",
      submenu: [
        { role: "quit", label: "退出智研" }
      ]
    },
    {
      label: "编辑",
      submenu: [
        { role: "undo", label: "撤销" },
        { role: "redo", label: "重做" },
        { type: "separator" },
        { role: "cut", label: "剪切" },
        { role: "copy", label: "复制" },
        { role: "paste", label: "粘贴" },
        { role: "selectAll", label: "全选" }
      ]
    },
    {
      label: "视图",
      submenu: [
        { role: "reload", label: "重新载入" },
        { role: "toggleDevTools", label: "开发者工具" },
        { type: "separator" },
        { role: "resetZoom", label: "实际大小" },
        { role: "zoomIn", label: "放大" },
        { role: "zoomOut", label: "缩小" },
        { type: "separator" },
        { role: "togglefullscreen", label: "全屏" }
      ]
    }
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

/* ── IPC：存储 ─────────────────────────────────────────────────────────── */

function registerIpc() {
  ipcMain.handle("rd:app:info", () => ({
    version: app.getVersion(),
    dataDir: storage.dir(),
    migration: migrationReport
  }));

  ipcMain.handle("rd:fs:exists", (_e, p) => storage.exists(p));
  ipcMain.handle("rd:fs:readText", (_e, p) => storage.readText(p));
  ipcMain.handle("rd:fs:writeText", (_e, p, content) => storage.writeAtomic(p, content));
  ipcMain.handle("rd:fs:writeBytes", (_e, p, bytes) => storage.writeBytes(p, bytes));
  ipcMain.handle("rd:fs:readBytes", (_e, p, offset, length) => storage.readBytes(p, offset, length));
  ipcMain.handle("rd:fs:remove", (_e, p, ignoreAbsent) => storage.remove(p, ignoreAbsent));
  ipcMain.handle("rd:fs:stat", (_e, p) => storage.stat(p));
  ipcMain.handle("rd:fs:children", (_e, d) => storage.children(d));

  ipcMain.handle("rd:prefs:get", (_e, key) => storage.prefsGet(key));
  ipcMain.handle("rd:prefs:set", (_e, key, value) => storage.prefsSet(key, value));

  /* ── IPC：文献库 ─────────────────────────────────────────────────────── */

  ipcMain.handle("rd:library:read", () => library.readLibrary({ snapshotPath: storage.snapshotPath() }));
  ipcMain.handle("rd:library:probe", () => zapi.probe());

  /* ── IPC：对话框与系统 ───────────────────────────────────────────────── */

  ipcMain.handle("rd:dialog:chooseFile", async (_e, opts) => {
    const { mode = "open", title = "", filename = "", ext = "" } = opts || {};
    const filters = [];
    if (ext) filters.push({ name: `${ext.toUpperCase()} 文件`, extensions: [ext] });
    filters.push({ name: "所有文件", extensions: ["*"] });

    if (mode === "save") {
      const res = await dialog.showSaveDialog(mainWindow, {
        title,
        defaultPath: filename || undefined,
        filters
      });
      if (res.canceled || !res.filePath) return null;
      let p = res.filePath;
      if (ext && !p.toLowerCase().endsWith("." + ext.toLowerCase())) p += "." + ext;
      return p;
    }
    const res = await dialog.showOpenDialog(mainWindow, {
      title,
      properties: ["openFile"],
      filters
    });
    if (res.canceled || !res.filePaths || !res.filePaths.length) return null;
    return res.filePaths[0];
  });

  ipcMain.handle("rd:shell:reveal", (_e, p) => {
    try {
      shell.showItemInFolder(p);
      return true;
    } catch (e) {
      return false;
    }
  });

  ipcMain.handle("rd:clipboard:writeText", (_e, text) => {
    clipboard.writeText(String(text == null ? "" : text));
    return true;
  });

  ipcMain.handle("rd:window:close", () => {
    allowClose = true;
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.close();
  });

  ipcMain.handle("rd:log", (_e, msg) => {
    process.stderr.write(`[researchdesk] ${msg}\n`);
  });

  /* ── IPC：XLSX 读取（替代 XPCOM nsIZipReader） ───────────────────────── */

  ipcMain.handle("rd:zip:readTexts", async (_e, filePath, names) => {
    const JSZip = require("jszip");
    const buf = await fs.readFile(filePath);
    const zip = await JSZip.loadAsync(buf);
    const out = {};
    for (const name of names || []) {
      const entry = zip.file(name);
      out[name] = entry ? await entry.async("string") : "";
    }
    return out;
  });
}

/* ── 启动 ──────────────────────────────────────────────────────────────── */

app.whenReady().then(async () => {
  storage.init(app);
  migrationReport = await storage.migrateFromZoteroIfNeeded();
  registerIpc();
  buildMenu();
  createWindow();

  if (process.argv.includes("--selftest")) runSelfTest();
  if (process.argv.includes("--selftest-views")) runViewTest();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

/* 自检模式：等待渲染层初始化完成后采集运行状态，用于无人值守验证。 */
async function runSelfTest() {
  const win = mainWindow;
  const errors = [];
  win.webContents.on("console-message", (_e, level, message) => {
    if (level >= 3) errors.push(message);
  });
  try {
    await new Promise((r) => setTimeout(r, 9000));
    const report = await win.webContents.executeJavaScript(`(() => {
      const rd = window.ResearchDesk;
      const nav = document.querySelector('#nav .nav-button[aria-current="page"], #nav .nav-button.selected');
      return {
        title: document.title,
        currentTitle: document.querySelector('#current-title')?.textContent || '',
        saveStatus: document.querySelector('#save-status')?.textContent || '',
        contentText: (document.querySelector('#rd-content')?.innerText || '').slice(0, 400),
        navButtons: document.querySelectorAll('#nav .nav-button').length,
        emptySymbol: !!document.querySelector('#rd-content .empty-symbol'),
        hasRDCore: typeof window.RDCore === 'object',
        hasResearchDesk: typeof window.ResearchDesk === 'object'
      };
    })()`);
    console.log("SELFTEST " + JSON.stringify({ report, errors, migration: migrationReport }, null, 1));
  } catch (e) {
    console.log("SELFTEST_ERROR " + (e && e.stack ? e.stack : e));
  }
  allowClose = true;
  app.exit(0);
}

/* 逐视图验证：点击全部导航、检查渲染结果、验证手动摘录入口，并截图。 */
async function runViewTest() {
  const win = mainWindow;
  const errors = [];
  win.webContents.on("console-message", (_e, level, message) => {
    if (level >= 3) errors.push(message);
  });
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  try {
    await sleep(9000);

    const views = ["notes", "matrices", "workspace", "library", "ideas", "home", "fields", "data", "settings"];
    const results = [];
    for (const view of views) {
      const r = await win.webContents.executeJavaScript(`(async () => {
        const btn = document.querySelector('#nav .nav-button[data-view="${view}"]');
        if (!btn) return { view: "${view}", error: "导航按钮缺失" };
        btn.click();
        await new Promise(r => setTimeout(r, 900));
        const c = document.querySelector('#rd-content');
        return {
          view: "${view}",
          title: document.querySelector('#current-title')?.textContent || '',
          chars: (c?.innerText || '').length,
          empty: !!c?.querySelector('.empty-symbol'),
          folders: c?.querySelectorAll('.rd-folder-branch').length || 0,
          paperRows: c?.querySelectorAll('.paper-row, .rd21-paper-row').length || 0
        };
      })()`);
      results.push(r);
      if (process.argv.includes("--shots")) {
        const page = await win.webContents.capturePage();
        const fsx = require("node:fs");
        const dirArg = process.argv.indexOf("--shots-dir");
        const outDir = dirArg >= 0 && process.argv[dirArg + 1]
          ? process.argv[dirArg + 1]
          : storage.dir();
        fsx.mkdirSync(outDir, { recursive: true });
        fsx.writeFileSync(path.join(outDir, "shot-" + view + ".png"), page.toPNG());
      }
    }

    // 手动摘录入口验证：进入「我的笔记」，选中一条笔记，点「添加摘录」
    const excerpt = await win.webContents.executeJavaScript(`(async () => {
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      document.querySelector('#nav .nav-button[data-view="notes"]').click();
      await sleep(900);
      const addBtn = [...document.querySelectorAll('#rd-content [data-action="add-excerpt"]')];
      if (!addBtn.length) return { ok: false, reason: "未找到「添加摘录」按钮" };
      addBtn[0].click();
      await sleep(700);
      const form = document.querySelector('#excerpt-form');
      if (!form) return { ok: false, reason: "摘录表单未弹出" };
      const src = form.dataset.source;
      form.elements.namedItem('text').value = '自检写入的测试摘录';
      form.elements.namedItem('page').value = '12';
      document.querySelector('[data-action="save-excerpt"]').click();
      await sleep(1200);
      const modalOpen = !!document.querySelector('#excerpt-form');
      const body = document.querySelector('#rd-content')?.innerText || '';
      return { ok: true, source: src, modalClosed: !modalOpen, excerptVisible: body.includes('自检写入的测试摘录') };
    })()`);

    // 集合树验证：进入「Zotero 文件夹」，点击一个顶层文件夹
    const folder = await win.webContents.executeJavaScript(`(async () => {
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      document.querySelector('#nav .nav-button[data-view="library"]').click();
      await sleep(900);
      const labels = [...document.querySelectorAll('#rd-content [data-action="choose-folder"]')];
      const branches = labels.filter(b => b.classList.contains('rd-folder-label'));
      if (!branches.length) return { ok: false, reason: "目录树为空" };
      const name = branches[0].querySelector('.rd-folder-text')?.textContent || '';
      branches[0].click();
      await sleep(900);
      const sel = document.querySelector('#rd-content .rd-folder-line.selected .rd-folder-text')?.textContent || '';
      const label = document.querySelector('#rd-content .folder-current, #rd-content .library-meta')?.textContent || '';
      return { ok: true, clicked: name, selectedAfter: sel, meta: label.slice(0, 80) };
    })()`);

    // 目录树展开/收起验证：点击带子目录的文件夹，确认子节点出现并可再次收起。
    const tree = await win.webContents.executeJavaScript(`(async () => {
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      document.querySelector('#nav .nav-button[data-view="library"]').click();
      await sleep(900);
      const toggles = [...document.querySelectorAll('#rd-content .rd-folder-toggle:not([disabled])')];
      if (!toggles.length) return { ok: false, reason: "没有可展开的文件夹" };
      const btn = toggles[0];
      const label = btn.parentElement.querySelector('.rd-folder-text')?.textContent || '';
      const before = document.querySelectorAll('#rd-content .rd-folder-branch').length;
      btn.click(); await sleep(700);
      const after = document.querySelectorAll('#rd-content .rd-folder-branch').length;
      const aria = document.querySelector('#rd-content .rd-folder-toggle:not([disabled])')?.getAttribute('aria-expanded');
      let collapsed = null;
      const again = document.querySelector('#rd-content .rd-folder-toggle:not([disabled])');
      if (again) { again.click(); await sleep(700);
        collapsed = document.querySelectorAll('#rd-content .rd-folder-branch').length; }
      return { ok: after > before && collapsed === before, label, before, after, collapsed, aria };
    })()`);

    const shot = await win.webContents.capturePage();
    const fs = require("node:fs");
    const out = path.join(storage.dir(), "selftest-screenshot.png");
    fs.writeFileSync(out, shot.toPNG());
    console.log("VIEWTEST " + JSON.stringify({ results, excerpt, folder, tree, errors, screenshot: out }, null, 1));
  } catch (e) {
    console.log("VIEWTEST_ERROR " + (e && e.stack ? e.stack : e));
  }
  allowClose = true;
  app.exit(0);
}

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
