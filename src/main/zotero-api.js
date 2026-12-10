/* 智研 Research Desk — Zotero 本地 API 客户端（主进程）
 *
 * 只读访问本机 Zotero 桌面端暴露的 Web API v3 本地实现：
 *   base = http://127.0.0.1:23119/api/
 * 读请求无需鉴权；本应用从不向 Zotero 写入任何数据。
 *
 * 前置条件（由用户在 Zotero 中开启）：
 *   设置 → 高级 → 允许本机其他应用与 Zotero 通信
 * 未开启时返回 403；Zotero 未运行时连接被拒绝。
 */
const http = require("node:http");

const HOST = "127.0.0.1";
const DEFAULT_PORT = 23119;
const API_VERSION = "3";
const TIMEOUT_MS = 20000;

let cachedServerId = null;

function request(path, { port = DEFAULT_PORT, timeout = TIMEOUT_MS } = {}) {
  return new Promise((resolve, reject) => {
    const headers = { "Zotero-API-Version": API_VERSION, Accept: "application/json" };
    if (cachedServerId) headers["Zotero-Server-ID"] = cachedServerId;
    const req = http.request(
      { host: HOST, port, path, method: "GET", headers },
      (res) => {
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => {
          const body = Buffer.concat(chunks);
          const serverId = res.headers["zotero-server-id"];
          if (serverId) cachedServerId = String(serverId);
          resolve({
            status: res.statusCode,
            headers: res.headers,
            body,
            serverId: serverId ? String(serverId) : null
          });
        });
      }
    );
    req.setTimeout(timeout, () => {
      req.destroy();
      reject(Object.assign(new Error("请求 Zotero 超时"), { code: "ETIMEDOUT" }));
    });
    req.on("error", reject);
    req.end();
  });
}

/** 探测 Zotero 是否在运行、本地 API 是否已开启。永不抛出。 */
async function probe(port = DEFAULT_PORT) {
  try {
    const res = await request("/api/", { port, timeout: 4000 });
    if (res.status === 403) {
      return {
        ok: false,
        reason: "api-disabled",
        message: "Zotero 已运行，但本地 API 未开启。请到 Zotero「设置 → 高级」勾选「允许本机其他应用与 Zotero 通信」。"
      };
    }
    if (res.status !== 200) {
      return { ok: false, reason: "bad-status", message: `Zotero 本地 API 返回异常状态 ${res.status}。` };
    }
    return {
      ok: true,
      reason: "ok",
      apiVersion: String(res.headers["zotero-api-version"] || ""),
      schemaVersion: String(res.headers["zotero-schema-version"] || ""),
      serverId: res.serverId,
      zoteroVersion: String(res.headers["x-zotero-version"] || "")
    };
  } catch (e) {
    if (e.code === "ECONNREFUSED" || e.code === "ECONNRESET" || e.code === "EHOSTUNREACH") {
      return { ok: false, reason: "not-running", message: "未检测到 Zotero。请先启动 Zotero 桌面端。" };
    }
    if (e.code === "ETIMEDOUT") {
      return { ok: false, reason: "timeout", message: "连接 Zotero 超时，请确认 Zotero 正在运行且未卡死。" };
    }
    return { ok: false, reason: "unknown", message: `无法连接 Zotero：${e.message}` };
  }
}

/** 读取 JSON。失败时抛出带 code 的错误。 */
async function getJSON(path, port = DEFAULT_PORT) {
  const res = await request(path, { port });
  if (res.status === 403) {
    throw Object.assign(new Error("Zotero 本地 API 未开启（403）。请到 Zotero「设置 → 高级」勾选允许本机通信。"), {
      code: "API_DISABLED"
    });
  }
  if (res.status === 412) {
    throw Object.assign(new Error("Zotero 数据库已更换（Server-ID 不匹配），请重启智研以重新识别文献库。"), {
      code: "SERVER_CHANGED"
    });
  }
  if (res.status !== 200) {
    throw Object.assign(new Error(`Zotero 本地 API 返回 ${res.status}：${path}`), { code: "BAD_STATUS" });
  }
  return JSON.parse(res.body.toString("utf8"));
}

/** 当前识别到的 Zotero 实例 ID（用于判断数据库是否被更换）。 */
function serverId() {
  return cachedServerId;
}

function resetServerId() {
  cachedServerId = null;
}

module.exports = { probe, getJSON, serverId, resetServerId, DEFAULT_PORT };
