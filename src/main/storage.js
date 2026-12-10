/* 智研 Research Desk — 本地存储（主进程）
 *
 * 承接插件版的 IOUtils / PathUtils / Zotero.File 职责。
 * 研究数据完全独立于 Zotero 存放在应用自己的 userData 目录。
 */
const fs = require("node:fs/promises");
const path = require("node:path");
const os = require("node:os");

const DATA_FILE = "researchdesk-research-data.json";
const HISTORY_FILE = "researchdesk-history.json";
const SNAPSHOT_FILE = "researchdesk-library-snapshot.json";
const PREFS_FILE = "researchdesk-prefs.json";

let dataDir = null;

function init(app) {
  dataDir = app.getPath("userData");
  return dataDir;
}

function dir() {
  return dataDir;
}

const dataPath = () => path.join(dataDir, DATA_FILE);
const historyPath = () => path.join(dataDir, HISTORY_FILE);
const snapshotPath = () => path.join(dataDir, SNAPSHOT_FILE);
const prefsPath = () => path.join(dataDir, PREFS_FILE);

async function exists(p) {
  try {
    await fs.access(p);
    return true;
  } catch (e) {
    return false;
  }
}

/** 原子写入：先写临时文件再改名，避免中途崩溃损坏数据。 */
async function writeAtomic(p, content) {
  await fs.mkdir(path.dirname(p), { recursive: true });
  const tmp = `${p}.tmp`;
  await fs.writeFile(tmp, content);
  await fs.rename(tmp, p);
}

async function readText(p) {
  return fs.readFile(p, "utf8");
}

async function writeBytes(p, bytes) {
  await fs.mkdir(path.dirname(p), { recursive: true });
  await fs.writeFile(p, Buffer.from(bytes));
}

async function readBytes(p, offset = 0, length = null) {
  const buf = await fs.readFile(p);
  const end = length == null ? buf.length : Math.min(buf.length, offset + length);
  return new Uint8Array(buf.subarray(offset, end));
}

async function remove(p, ignoreAbsent = true) {
  try {
    await fs.unlink(p);
  } catch (e) {
    if (!ignoreAbsent || e.code !== "ENOENT") throw e;
  }
}

async function stat(p) {
  const s = await fs.stat(p);
  return { size: s.size, mtimeMs: s.mtimeMs, isDirectory: s.isDirectory() };
}

async function children(d) {
  try {
    return await fs.readdir(d);
  } catch (e) {
    return [];
  }
}

/* ── 偏好设置（替代 Zotero.Prefs） ─────────────────────────────────────── */

let prefsCache = null;

async function loadPrefs() {
  if (prefsCache) return prefsCache;
  try {
    prefsCache = JSON.parse(await fs.readFile(prefsPath(), "utf8"));
  } catch (e) {
    prefsCache = {};
  }
  return prefsCache;
}

async function prefsGet(key) {
  const p = await loadPrefs();
  return Object.prototype.hasOwnProperty.call(p, key) ? p[key] : undefined;
}

async function prefsSet(key, value) {
  const p = await loadPrefs();
  p[key] = value;
  await writeAtomic(prefsPath(), JSON.stringify(p, null, 2));
}

/* ── 首次启动迁移 ──────────────────────────────────────────────────────── */

/** 定位 Zotero 配置目录下的智研数据文件（只读探测，不修改 Zotero 任何文件）。 */
async function findLegacyData() {
  const roots = [];
  if (process.platform === "win32") {
    if (process.env.APPDATA) roots.push(path.join(process.env.APPDATA, "Zotero", "Zotero", "Profiles"));
    roots.push(path.join(os.homedir(), "Zotero"));
  } else if (process.platform === "darwin") {
    roots.push(path.join(os.homedir(), "Library", "Application Support", "Zotero", "Profiles"));
    roots.push(path.join(os.homedir(), "Zotero"));
  } else {
    roots.push(path.join(os.homedir(), ".zotero", "zotero", "Profiles"));
    roots.push(path.join(os.homedir(), "Zotero"));
  }

  for (const root of roots) {
    let entries = [];
    try {
      entries = await fs.readdir(root, { withFileTypes: true });
    } catch (e) {
      continue;
    }
    const candidates = entries.filter((e) => e.isDirectory()).map((e) => path.join(root, e.name));
    candidates.push(root);
    for (const dir of candidates) {
      const p = path.join(dir, DATA_FILE);
      if (await exists(p)) return { dir, dataFile: p, historyFile: path.join(dir, HISTORY_FILE) };
    }
  }
  return null;
}

/**
 * 首次启动时把插件版的研究数据复制到应用数据目录。
 * 严格只读复制：不移动、不删除、不改写 Zotero 配置目录中的任何文件。
 * 已存在应用数据时直接跳过，绝不覆盖。
 */
async function migrateFromZoteroIfNeeded() {
  const report = { migrated: false, reason: "", files: [] };
  if (await exists(dataPath())) {
    report.reason = "应用数据目录已存在研究数据，跳过迁移。";
    return report;
  }
  const legacy = await findLegacyData();
  if (!legacy) {
    report.reason = "未在 Zotero 配置目录发现智研研究数据，将以空白工作台启动。";
    return report;
  }
  try {
    await fs.mkdir(dataDir, { recursive: true });
    await fs.copyFile(legacy.dataFile, dataPath());
    report.files.push(DATA_FILE);
    if (await exists(legacy.historyFile)) {
      await fs.copyFile(legacy.historyFile, historyPath());
      report.files.push(HISTORY_FILE);
    }
    report.migrated = true;
    report.from = legacy.dir;
    report.reason = "已从 Zotero 配置目录复制研究数据（原文件保持不变）。";
  } catch (e) {
    report.reason = `迁移失败：${e.message}`;
  }
  return report;
}

module.exports = {
  init, dir, dataPath, historyPath, snapshotPath,
  exists, writeAtomic, readText, writeBytes, readBytes, remove, stat, children,
  prefsGet, prefsSet, findLegacyData, migrateFromZoteroIfNeeded
};
