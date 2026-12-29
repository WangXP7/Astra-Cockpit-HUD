@echo off
where node >nul 2>&1
if errorlevel 1 goto offline
node "%~dp0tools\open.cjs"
if errorlevel 1 goto offline
start "" "http://127.0.0.1:4187/"
exit /b 0
:offline
start "" "%~dp0index.html"
