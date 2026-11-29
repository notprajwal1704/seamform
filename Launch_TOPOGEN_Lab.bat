@echo off
setlocal
title Seamform

set "NODE_EXE="
if exist "%~dp0runtime\node.exe" set "NODE_EXE=%~dp0runtime\node.exe"
if not defined NODE_EXE where node >nul 2>nul && for /f "delims=" %%I in ('where node') do if not defined NODE_EXE set "NODE_EXE=%%I"
if not defined NODE_EXE if exist "%LOCALAPPDATA%\Programs\nodejs\node.exe" set "NODE_EXE=%LOCALAPPDATA%\Programs\nodejs\node.exe"
if not defined NODE_EXE if exist "C:\Program Files\nodejs\node.exe" set "NODE_EXE=C:\Program Files\nodejs\node.exe"
if not defined NODE_EXE if exist "C:\Program Files (x86)\nodejs\node.exe" set "NODE_EXE=C:\Program Files (x86)\nodejs\node.exe"

if not defined NODE_EXE (
    echo [ERROR] Node.js was not found on this PC.
    echo Please install Node.js 18+ from https://nodejs.org/ and run this launcher again.
    pause
    exit /b 1
)

echo Keep this window open while using Seamform.
"%NODE_EXE%" "%~dp0TOPOGEN_FDM_Foundry\serve_lab.mjs" 8000 --open
if errorlevel 1 (
    echo.
    echo [ERROR] Server exited unexpectedly.
    pause
)
endlocal
