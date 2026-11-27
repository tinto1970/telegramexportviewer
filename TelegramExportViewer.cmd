@echo off
rem Starts Telegram Export Viewer (local server + app window)
where pwsh >nul 2>nul
if %errorlevel%==0 (
  start "" pwsh -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%~dp0server.ps1" %*
) else (
  start "" powershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%~dp0server.ps1" %*
)
