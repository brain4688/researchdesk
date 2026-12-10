/* 智研 Research Desk — 文献库适配器（主进程）
 *
 * 把 Zotero 本地 API 的 JSON 映射为原 engine.js buildItem() 的兼容结构，
 * 使 workbench.js 的 6000 余行界面逻辑无需重写。
 *
 * 与插件版的两处结构性差异：
 *   1. 主键前缀：插件版用 Zotero 内部 libraryID（本地文库恒为 1），
 *      本地 API 返回的是 Web 用户 ID（如 21957718）。为保证既有笔记零迁移，
 *      这里对 user 库固定输出 libraryID = 1，群组库输出 API 的 group id。
 *   2. 集合标识：插件版用数字内部 ID，本地 API 只给 8 位 key。
 *      因此集合与条目的关联全部改为 key 制（collectionKeys / parentKey）。
 */
const fs = require("node:fs/promises");
const path = require("node:path");
const zapi = require("./zotero-api");

const USER_LIBRARY_ID = 1; // 与既有研究数据主键 `1:KEY` 保持一致
const NON_REGULAR_TYPES = new Set(["attachment", "note", "annotation"]);

const str = (x) => String(x == null ? "" : x);

/** 沿用插件版的作者拼接规则：`姓, 名`，多作者以 `; ` 连接，不按 creatorType 过滤。
 *  Zotero Web API 对「单字段」创建者（中文姓名、机构名）只给 name，不给 firstName/lastName，
 *  插件版内部 getCreators() 则会把它放在 lastName 上，因此这里等价回退到 name。 */
function creatorsToString(creators) {
  try {
    return (creators || [])
      .map((c) => {
        const single = str(c.name).trim();
        if (single) return single;
        const given = str(c.firstName).trim();
        const family = str(c.lastName).trim();
        return family && given ? `${family}, ${given}` : family || given;
      })
      .filter(Boolean)
      .join("; ");
  } catch (e) {
    return "";
  }
}

/** 沿用插件版的年份提取正则，保证既有排序与显示不变。 */
function extractYear(date) {
  const m = str(date).match(/\b(1[5-9]\d{2}|20\d{2}|21\d{2})\b/);
  return m ? m[0] : "";
}

function libraryIdOf(lib) {
  if (!lib) return USER_LIBRARY_ID;
  return lib.type === "group" ? Number(lib.id) : USER_LIBRARY_ID;
}

function buildItem(raw) {
  const d = raw.data || {};
  const links = raw.links || {};
  const attach = links.attachment || {};
  return {
    libraryID: libraryIdOf(raw.library),
    key: str(d.key),
    title: str(d.title),
    authors: creatorsToString(d.creators),
    year: extractYear(d.date),
    date: str(d.date),
    journal: str(d.publicationTitle) || str(d.bookTitle) || str(d.publisher) || str(d.websiteTitle),
    doi: str(d.DOI),
    url: str(d.url),
    abstract: str(d.abstractNote),
    itemType: str(d.itemType),
    tags: (d.tags || []).map((t) => str(t.tag)).filter(Boolean),
    libraryName: str((raw.library && raw.library.name) || "我的文献库"),
    collectionKeys: Array.isArray(d.collections) ? d.collections.map(str) : [],
    hasPDF: attach.attachmentType === "application/pdf"
  };
}

/** 由 parentKey 链计算层级，供目录树缩进使用。 */
function withLevels(collections) {
  const byKey = new Map(collections.map((c) => [c.key, c]));
  const depthOf = (c, guard = 0) => {
    if (!c.parentKey || guard > 32) return 0;
    const parent = byKey.get(c.parentKey);
    return parent ? depthOf(parent, guard + 1) + 1 : 0;
  };
  return collections.map((c) => ({ ...c, level: depthOf(c) }));
}

async function readOneLibrary(prefix, libMeta, errors, out) {
  let collections = [];
  try {
    const raw = await zapi.getJSON(`${prefix}/collections`);
    collections = (raw || [])
      .filter((c) => c && c.data)
      .map((c) => ({
        key: str(c.key),
        libraryID: libMeta.id,
        name: str(c.data.name),
        parentKey: c.data.parentCollection ? str(c.data.parentCollection) : null
      }));
  } catch (e) {
    errors.push(`Zotero 收藏夹读取失败：${libMeta.name}：${e.message}`);
  }

  try {
    const raw = await zapi.getJSON(`${prefix}/items/top`);
    for (const it of raw || []) {
      const type = str(it && it.data && it.data.itemType);
      if (!it || !it.data || NON_REGULAR_TYPES.has(type)) continue;
      out.items.push(buildItem(it));
    }
  } catch (e) {
    errors.push(`${libMeta.name}：${e.message}`);
  }

  out.collections.push(...collections);
}

/**
 * 读取全部文献库。返回结构与插件版 readZoteroItems() 完全一致：
 *   { items, collections, libraries, errors }
 * 另附 stale / snapshotAt 字段，供界面提示「当前显示的是离线快照」。
 */
async function readLibrary({ snapshotPath } = {}) {
  const errors = [];
  const out = { items: [], collections: [], libraries: [] };

  const status = await zapi.probe();
  if (!status.ok) {
    return await fallback(status, errors, snapshotPath);
  }

  try {
    const userMeta = { id: USER_LIBRARY_ID, name: "我的文献库" };
    try {
      const probeItem = await zapi.getJSON("/api/users/0/items/top?limit=1");
      if (Array.isArray(probeItem) && probeItem[0] && probeItem[0].library) {
        userMeta.name = str(probeItem[0].library.name) || userMeta.name;
      }
    } catch (e) {
      /* 名称探测失败不影响主流程 */
    }
    out.libraries.push(userMeta);
    await readOneLibrary("/api/users/0", userMeta, errors, out);

    // 群组库：现无群组笔记，但保留支持以免日后无法关联。
    try {
      const groups = await zapi.getJSON("/api/users/0/groups");
      for (const g of groups || []) {
        const gid = Number(g.id);
        if (!Number.isFinite(gid)) continue;
        const meta = { id: gid, name: str(g.name) || `群组 ${gid}` };
        out.libraries.push(meta);
        await readOneLibrary(`/api/groups/${gid}`, meta, errors, out);
      }
    } catch (e) {
      /* 无群组或端点不可用时静默跳过 */
    }
  } catch (e) {
    errors.push(e.message);
    return await fallback({ ok: false, reason: "read-failed", message: e.message }, errors, snapshotPath);
  }

  out.collections = withLevels(out.collections);
  out.items.sort(
    (a, b) =>
      (b.year || "").localeCompare(a.year || "") || a.title.localeCompare(b.title, "zh-CN")
  );

  const result = { ...out, errors, stale: false, snapshotAt: null };
  if (snapshotPath) await saveSnapshot(snapshotPath, result).catch(() => {});
  return result;
}

async function fallback(status, errors, snapshotPath) {
  const base = { items: [], collections: [], libraries: [], errors: [...errors] };
  if (snapshotPath) {
    try {
      const cached = JSON.parse(await fs.readFile(snapshotPath, "utf8"));
      return {
        items: cached.items || [],
        collections: cached.collections || [],
        libraries: cached.libraries || [],
        errors: [...base.errors, status.message],
        stale: true,
        snapshotAt: cached.snapshotAt || null,
        staleReason: status.reason
      };
    } catch (e) {
      /* 无快照 */
    }
  }
  return { ...base, errors: [...base.errors, status.message], stale: true, snapshotAt: null, staleReason: status.reason };
}

async function saveSnapshot(snapshotPath, result) {
  await fs.mkdir(path.dirname(snapshotPath), { recursive: true });
  await fs.writeFile(
    snapshotPath,
    JSON.stringify({ ...result, snapshotAt: new Date().toISOString() }),
    "utf8"
  );
}

module.exports = { readLibrary, USER_LIBRARY_ID };
