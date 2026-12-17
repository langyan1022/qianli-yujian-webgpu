@echo off
setlocal
chcp 65001 >nul
set "PYTHONUTF8=1"
set "PYTHONIOENCODING=utf-8"
set "PYTHONUNBUFFERED=1"
set "QIANLI_DEDICATED=1"
call "%~dp0启动游戏.cmd"
exit /b %errorlevel%
