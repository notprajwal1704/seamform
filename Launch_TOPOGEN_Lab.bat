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

set "PORT=8000"
for /f "delims=" %%P in ('powershell -NoProfile -Command "for($p=8000;$p -le 8050;$p++){try{$l=[System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback,$p);$l.Start();$l.Stop();$p;break}catch{}}"') do set "PORT=%%P"

echo Starting Seamform on http://127.0.0.1:%PORT%/index_TOPOGEN_PQM_ELASTICA_FDM.html
echo Keep this window open while using the app. Press Ctrl+C or close this window to stop.
echo.

start "" cmd /c "timeout /t 1 /nobreak >nul & start "" "http://127.0.0.1:%PORT%/index_TOPOGEN_PQM_ELASTICA_FDM.html""
"%NODE_EXE%" "%~dp0TOPOGEN_FDM_Foundry\serve_lab.mjs" %PORT%
if errorlevel 1 (
    echo.
    echo [ERROR] Server exited unexpectedly.
    pause
)
endlocal
