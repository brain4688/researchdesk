@echo off
chcp 65001 >nul
REM 智研 Research Desk 启动器
REM 取消 ELECTRON_RUN_AS_NODE，否则 Electron 会退化为纯 Node 而无法启动窗口
set "ELECTRON_RUN_AS_NODE="
cd /d "%~dp0"
if not exist "%~dp0node_modules\electron\dist\electron.exe" (
  echo 未找到 Electron 运行文件，请先在项目目录执行：npm install
  pause
  exit /b 1
)
start "" "%~dp0node_modules\electron\dist\electron.exe" "%~dp0"
