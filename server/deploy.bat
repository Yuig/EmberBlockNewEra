@echo off
chcp 65001 >nul
title EmberBlock - Ember ID server setup
cd /d "%~dp0"
echo ================================================
echo  EmberBlock: Ember ID server setup
echo ================================================
if not exist "%~dp0deploy.js" (
  echo ERROR: deploy.js not found next to this file.
  echo Extract the whole zip archive first, then run deploy.bat from the extracted "server" folder.
  pause
  exit /b 1
)
where node >nul 2>nul
if errorlevel 1 (
  echo ERROR: Node.js is not installed. Get it from https://nodejs.org and run this file again.
  pause
  exit /b 1
)
echo Node.js found:
node --version
echo.
node "%~dp0deploy.js"
echo.
echo Finished. Press any key to close this window.
pause >nul
