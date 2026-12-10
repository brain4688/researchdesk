<div align="center">

<img src="docs/screenshots/logo.png"
     alt="Research Desk Logo"
     width="100">
     
# 智研 Research Desk

**让文献阅读有积累，让研究比较有依据。**

面向文献综述写作的本地工作台。管理文献笔记、横向对比矩阵、论文章节与研究线索——数据全部保存在本地。

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Platform](https://img.shields.io/badge/Platform-Windows%2010%2F11-lightgrey.svg)](https://github.com/brain4688/researchdesk/releases)
[![Electron](https://img.shields.io/badge/Electron-33-47848F.svg)](https://www.electronjs.org/)
[![Release](https://img.shields.io/badge/Release-v0.11.0-green.svg)](https://github.com/brain4688/researchdesk/releases/tag/v0.11.0)

[下载桌面版](https://github.com/brain4688/researchdesk/releases) · [Zotero 插件版](https://github.com/brain4688/researchdesk/releases) · [使用指南](USAGE.md)

</div>

---

## 一览

![研究概览](docs/screenshots/dashboard.png)

<details>
<summary><b>更多界面截图</b>（点击展开）</summary>

<br>

**文献笔记** — 结构化字段、原文摘录、编辑历史

![文献笔记](docs/screenshots/notes.png)

<br>

**文献矩阵** — 自定义字段横向对比，Excel 导出

![文献矩阵](docs/screenshots/matrix.png)

<br>

**Zotero 文件夹** — 保留原始层级，支持阅读状态

![Zotero 文件夹](docs/screenshots/library.png)

<br>

**论文项目与章节** — 自建章节树，与文献双向关联

![论文项目与章节](docs/screenshots/workspace.png)

</details>

---

## 两个版本

| | 独立桌面版 | Zotero 插件版 |
|---|---|---|
| 版本 | **v0.11.0** | v0.10.2 |
| 运行方式 | 独立 Electron 应用 | 依附 Zotero 7–10 |
| Zotero 需运行 | 否（用离线快照，题录不更新） | 是 |
| PDF 摘录 / 批注导入 | 不支持 | 支持 |
| 数据位置 | 应用数据目录 | Zotero 配置目录 |

两者共用同一套数据格式。独立版首次启动会**只读复制**插件版已有数据，原文件不改动。

---

## 核心功能

- 文献笔记：结构化分析字段、原文摘录、笔记模板、编辑历史与一键撤销
- 文献矩阵：动态范围、筛选、排序、转置、区域粘贴，Excel 导出
- 论文项目：多级章节树、章节笔记、文献双向关联
- 研究线索：看板式记录想法与分歧
- 数据主权：全部本地存储，JSON 备份可完整恢复

插件版额外支持 Zotero 阅读器选区摘录与批注导入；独立版以手动录入摘录替代。

---

## 快速开始

### 独立桌面版

1. 从 [Releases](https://github.com/brain4688/researchdesk/releases) 下载 `智研ResearchDesk-*-安装包.exe`
2. 双击安装（自动创建桌面与开始菜单快捷方式）
3. 在 Zotero 中开启本地 API：**编辑 → 设置 → 高级 → 勾选「允许其他应用与 Zotero 通信」**

Zotero 未运行时应用会自动改用上次的题录快照，笔记照常读写。

数据保存在 `C:\Users\<用户名>\AppData\Roaming\智研 Research Desk\`，建议定期用「导出研究资料 → 备份 JSON」备份。

### Zotero 插件版

1. 从 [Releases](https://github.com/brain4688/researchdesk/releases) 下载 `ResearchDesk_v0_10_2-GitHub版.xpi`（不要解压）
2. Zotero → 工具 → 插件 → 齿轮图标 → 从文件安装插件
3. 重启 Zotero，从智研入口打开工作台

兼容 Zotero 7.0–10.x。该 XPI 已移除原清单中指向无效域名的 `update_url`，避免检查更新时报错。

完整说明见 [USAGE.md](USAGE.md)。

---

## 从源码构建

需要 Node.js 20+（推荐 22 LTS）。

```bash
git clone https://github.com/brain4688/researchdesk.git
cd researchdesk
npm install
npm start          # 开发运行
npm run dist       # 打包 Windows 安装包
```

打包产物在 `dist/`。`build/afterPack.js` 会在打包时调用 `build/tools/rcedit-x64.exe` 为 exe 注入图标（该工具来自 electron-builder 的 winCodeSign 缓存，随仓库附带）。

自检命令：

```bash
npx electron . --selftest          # 数据加载检查
npx electron . --selftest-views    # 逐视图渲染验证
```

---

## 技术架构

| 层 | 技术 |
|---|---|
| 主进程 | Electron 33、Node.js IPC、原生对话框 |
| 题录适配 | Zotero 本地 HTTP API（`localhost:23119`） |
| 渲染层 | 原生 JS + CSS，经 `rd-shim.js` 桥接平台能力 |
| 表格导出 | JSZip（xlsx） |
| 数据存储 | JSON 文件 |

```
src/
├── main/       窗口、IPC、存储、题录适配器
├── preload/    contextBridge 安全桥接
└── renderer/   界面、引擎、导入导出、平台垫片
build/          图标与打包钩子
docs/screenshots/  界面截图
```

本仓库只包含独立版源码；插件版以编译好的 XPI 形式在 Releases 提供。

---

## 已知限制

- 独立版题录依赖 Zotero 本地 API；离线快照只反映上次成功读取时的内容
- 独立版不支持 PDF 阅读与批注导入
- 仅在 Windows 10/11 x64 上验证

## 许可

[MIT](LICENSE) © 2026 Ziyu
