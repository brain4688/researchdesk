# 智研 Research Desk

面向文献综述写作的文献研究工作台，提供两种形态：

| | **独立桌面版**（推荐） | **Zotero 插件版** |
|---|---|---|
| 版本 | v0.11.0 | v0.10.2 |
| 运行方式 | 独立 Electron 应用 | 依附 Zotero 7–10 |
| 题录来源 | Zotero 本地 API + 离线快照 | Zotero 内部接口 |
| Zotero 需运行 | 否（离线快照可读，题录不更新） | 是 |
| PDF 摘录/批注导入 | 不支持 | 支持 |
| 数据位置 | 应用数据目录 | Zotero 配置目录 |

两者共用同一套研究数据格式。独立版首次启动会**只读复制**插件版已有数据，原文件不改动。

两个版本均在 [Releases](https://github.com/brain4688/researchdesk/releases) 页面下载。

## 功能

- **文献清单**：读取题录，保留文件夹层级与阅读状态
- **文献笔记**：结构化笔记模板、原文摘录、分析字段
- **文献矩阵**：按自定义字段横向比较多篇文献，支持 Excel 导出
- **论文项目与章节**：自建项目、章节树与章节笔记，可与文献双向关联
- **研究线索**：看板式记录研究想法与分歧
- **模板与条目**：自定义笔记模板与分析条目
- **导出研究资料**：Excel / JSON 备份，支持从备份恢复

插件版额外支持 Zotero 阅读器选区摘录与批注导入；独立版提供手动录入摘录作为替代。

---

## 独立桌面版

### 安装

从 [Releases](https://github.com/brain4688/researchdesk/releases) 下载 `智研ResearchDesk-*-安装包.exe`，双击安装。安装程序会自动创建桌面与开始菜单快捷方式。

### 配置 Zotero（一次性）

应用通过 Zotero 的本地 HTTP API 读取题录，需要先在 Zotero 中开启：

> 编辑 → 设置 → 高级 → 勾选「允许其他应用与 Zotero 通信」

使用时 **Zotero 最好保持运行**。若未运行，应用会提示"未连接 Zotero"并改用上次的题录快照——笔记读写不受影响，但题录不会更新。

### 数据位置

首次启动会从 Zotero 配置目录只读复制已有研究数据（若你曾使用插件版）。之后数据保存在：

```
C:\Users\<用户名>\AppData\Roaming\智研 Research Desk\
```

建议定期使用「导出研究资料 → 备份 JSON」进行备份。

---

## Zotero 插件版

### 安装

从 [Releases](https://github.com/brain4688/researchdesk/releases) 下载 `ResearchDesk_v0_10_2-GitHub版.xpi`，**不要解压**。

1. Zotero → 工具 → 插件（Plugins）→ 齿轮图标 → 从文件安装插件
2. 按提示重启 Zotero
3. 从智研入口打开工作台

兼容范围：Zotero 7.0–10.x（清单声明，未在全部版本实机验证）。Zotero 6 与 11 不在范围内。

该 XPI 已移除原清单中指向无效域名的 `update_url`，避免 Zotero 检查更新时报错。覆盖安装旧版前，请先导出完整 JSON 备份。

---

## 从源码运行

需要 Node.js 20+（推荐 22 LTS）。

```bash
git clone https://github.com/brain4688/researchdesk.git
cd researchdesk
npm install
npm start
```

打包 Windows 安装包：

```bash
npm run dist
```

产物位于 `dist/`。打包脚本通过 `build/afterPack.js` 调用 `build/tools/rcedit-x64.exe` 为 exe 注入图标。该工具来自 electron-builder 的 winCodeSign 缓存，随仓库附带以确保开箱可用。

### 自检模式

```bash
npx electron . --selftest          # 启动并检查数据加载
npx electron . --selftest-views    # 逐视图渲染验证并截图
```

---

## 技术架构

| 层 | 技术 | 说明 |
|---|---|---|
| 主进程 | Electron 33 | 窗口生命周期、IPC、文件系统、原生对话框 |
| 题录适配 | 本地 HTTP API | `localhost:23119/api/users/0`，无需鉴权 |
| 渲染层 | 原生 JS + CSS | 沿用插件版代码，通过 `rd-shim.js` 桥接平台能力 |
| 表格导出 | JSZip | 生成 xlsx，不依赖 Office |
| 数据存储 | JSON 文件 | `researchdesk-research-data.json` + `researchdesk-history.json` |

### 目录结构

```
src/
├── main/          主进程：窗口、IPC、存储、题录适配器、API 客户端
├── preload/       contextBridge 安全桥接层
└── renderer/      渲染层：界面、引擎、导入导出、平台垫片
build/
├── afterPack.js   打包后图标注入钩子
├── icon.ico/png   应用图标
└── tools/         rcedit 工具
```

本仓库只包含独立版源码。插件版以编译好的 XPI 形式在 Releases 提供，不再维护插件版源码。

## 已知限制

- 独立版题录依赖 Zotero 本地 API；离线快照只能提供上次成功读取的内容
- 独立版不支持 PDF 阅读与批注导入，摘录需手动录入
- Windows 下 exe 图标需通过 `afterPack` 注入，因为 electron-builder 的资源编辑功能在部分权限受限环境无法工作
- 仅在 Windows 10/11 x64 上验证

## 许可

[MIT](LICENSE)
