@echo off
cd /d "%~dp0"
where npm >nul 2>nul || (echo Node.js not found. Install it from https://nodejs.org & pause & exit /b 1)
if not exist node_modules\electron call npm install
call npm start
if errorlevel 1 pause
