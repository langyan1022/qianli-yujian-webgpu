@echo off
setlocal
chcp 65001 >nul
set "PYTHONUTF8=1"
set "PYTHONIOENCODING=utf-8"
set "PYTHONUNBUFFERED=1"
title 千里江山 · 御剑行
pushd "%~dp0" || exit /b 1
set "GAME_URL=http://127.0.0.1:4174/"
if "%QIANLI_DEDICATED%"=="1" set "BROWSER=%~dp0scripts\open-dedicated.js"

rem Reuse a running copy of the game on its standard port.
curl.exe --noproxy "*" -fsS --max-time 2 "%GAME_URL%package.json" 2>nul | findstr /L /C:"qianli-yujian-webgpu" >nul
if not errorlevel 1 (
    if "%QIANLI_DEDICATED%"=="1" (
        node scripts\open-dedicated.js "%GAME_URL%"
        if errorlevel 1 goto :failed
    ) else (
        start "" "%GAME_URL%"
    )
    popd
    exit /b 0
)

where npm.cmd >nul 2>&1
if errorlevel 1 (
    echo 请先安装 Node.js LTS，然后重新双击本脚本。
    goto :failed
)
if not exist "node_modules\.bin\vite.cmd" (
    echo 正在安装游戏依赖，请稍候……
    call npm.cmd ci
    if errorlevel 1 goto :failed
)

echo 游戏将在浏览器中打开。游玩时请保留此窗口，按 Ctrl+C 可停止服务。
call npm.cmd run dev -- --host 127.0.0.1 --strictPort --open
if errorlevel 1 goto :failed
popd
exit /b 0

:failed
echo 启动失败，请查看上方提示。
pause
popd
exit /b 1
