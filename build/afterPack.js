/**
 * electron-builder afterPack 钩子：给打包后的 exe 注入「研」字图标。
 *
 * 为什么需要它：electron-builder 的 win.signAndEditExecutable 依赖 winCodeSign
 * 缓存解压，而其中 darwin 符号链接在非管理员权限下无法创建，会导致打包失败。
 * 因此该选项被关闭，exe 保留 Electron 默认图标——桌面快捷方式与任务栏看到的
 * 都是这个默认图标。这里用随工程携带的 rcedit 直接改 exe 资源，绕开该限制。
 *
 * context.appOutDir 指向 dist/win-unpacked，此时 NSIS 尚未生成安装包，
 * 因此注入后的图标会一并进入最终安装包及其创建的快捷方式。
 */
const path = require("node:path");
const { execFileSync } = require("node:child_process");

module.exports = async function afterPack(context) {
  if (context.electronPlatformName !== "win32") return;

  const exeName = context.packager.appInfo.productFilename + ".exe";
  const exePath = path.join(context.appOutDir, exeName);
  const iconPath = path.join(context.packager.projectDir, "build", "icon.ico");
  const rcedit = path.join(context.packager.projectDir, "build", "tools", "rcedit-x64.exe");

  execFileSync(rcedit, [exePath, "--set-icon", iconPath], { stdio: "pipe" });
  process.stdout.write(`[afterPack] 已为 ${exeName} 注入图标\n`);
};
