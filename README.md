
<div align="center">

<img src="docs/screenshots/banner.png" width="100%" alt="智研 Research Desk">

<br>

<img src="docs/screenshots/logo.png" width="80" alt="Research Desk Logo">

<h1>智研研究台</h1>

<p><strong>让文献阅读有积累，让研究比较有依据。</strong></p>

<p>
面向文献综述写作的本地工作台。<br>
结构化文献笔记 · 文献对比矩阵 · 论文项目 · 研究线索<br>
所有研究数据均保存在本地。
</p>

<p>
<a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue.svg"></a>
<a href="https://github.com/brain4688/researchdesk/releases"><img src="https://img.shields.io/badge/Platform-Windows%2010%2F11-lightgrey.svg"></a>
<a href="https://www.electronjs.org/"><img src="https://img.shields.io/badge/Electron-33-47848F.svg"></a>
<a href="https://github.com/brain4688/researchdesk/releases"><img src="https://img.shields.io/github/v/release/brain4688/researchdesk?color=green"></a>
</p>

<p>
<a href="https://github.com/brain4688/researchdesk/releases"><img src="https://img.shields.io/badge/下载桌面版-Windows-246B91?style=for-the-badge&logo=windows&logoColor

---


## 🖥️ 软件预览

<div align="center">

<img src="docs/screenshots/dashboard.png" width="100%" alt="Research Desk 工作台">

*在一个工作台中管理文献、笔记、研究线索与论文项目。*

</div>

## ✨ 核心功能

### 文献对比矩阵

**从逐篇阅读，走向系统性的横向比较。**

通过自定义研究字段，对多篇文献的理论、研究方法、
主要结论进行横向比较，辅助文献综述写作与研究缺口识别。

![文献对比矩阵](docs/screenshots/matrix.png)

支持筛选、排序、转置、自定义字段及 Excel 导出。

<table>
<tr>
<td width="50%" valign="top">

### 结构化文献笔记

将阅读过程中的研究问题、方法、结论与摘录
沉淀为可复用的研究资料。

<img src="docs/screenshots/notes.png" width="100%">

</td>
<td width="50%" valign="top">

### 论文项目管理

建立论文章节框架，关联文献与研究笔记，
连接文献阅读与论文写作。

<img src="docs/screenshots/workspace.png" width="100%">

</td>
</tr>
<tr>
<td valign="top">

### Zotero 文献管理

读取 Zotero 文献题录及文件夹层级，
保留原有文献组织结构。

<img src="docs/screenshots/library.png" width="100%">

</td>
<td valign="top">

### 本地研究工作台

- 看板式研究线索
- 自定义笔记模板
- 本地数据存储
- JSON 备份与恢复
- Excel 研究资料导出

</td>
</tr>
</table>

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


## 为什么选择 Research Desk？

Zotero 帮助你管理文献，而 Research Desk
帮助你将读过的文献转化为可积累、可比较、可复用的研究知识。

| 科研中的常见困扰 | Research Desk 的解决方式 |
|---|---|
| 读过很多论文，却记不住核心内容 | 结构化文献笔记 |
| 文献笔记缺少统一的分析框架 | 自定义研究模板 |
| 难以比较不同论文的理论与方法 | 多维文献对比矩阵 |
| 写综述时不得不重新阅读论文 | 矩阵比较与研究资料导出 |
| 研究灵感和想法分散 | 研究线索管理 |
| 阅读与论文写作相互脱节 | 论文项目与文献关联 |

## 科研工作流程

```mermaid
flowchart LR
    A[Zotero 文献库] --> B[结构化阅读]
    B --> C[文献对比矩阵]
    C --> D[研究线索]
    D --> E[论文项目]
    E --> F[研究资料导出]
```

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
