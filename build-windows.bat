@echo off
rem The window must never close by itself: the script restarts itself inside "cmd /k".
if defined EB_KEEP goto main
set EB_KEEP=1
start "EmberBlock build" cmd /k call "%~f0"
exit /b

:main
chcp 65001 >nul
setlocal EnableExtensions
cd /d "%~dp0"
title EmberBlock - build Windows Setup.exe
echo =====================================================
echo       EMBERBLOCK NEW ERA - WINDOWS INSTALLER
echo =====================================================
echo.

where node >nul 2>nul
if errorlevel 1 goto no_node
where npm >nul 2>nul
if errorlevel 1 goto no_npm
for /f "tokens=1" %%v in ('node -p "process.versions.node"') do set NODE_VERSION=%%v
for /f "tokens=1 delims=." %%v in ("%NODE_VERSION%") do set NODE_MAJOR=%%v
if %NODE_MAJOR% LSS 22 goto old_node
for /f "usebackq delims=" %%v in (`node -p "require('./package.json').version"`) do set APP_VERSION=%%v
if not exist "build\icon.ico" goto no_icon
if not exist "build\splash.bmp" goto no_splash
if not exist "ui-setup\index.html" goto no_setup_files
if not exist "src\setup\core.js" goto no_setup_files
set "EXE=release\EmberBlock-New-Era-Setup-%APP_VERSION%-x64.exe"

echo Folder: %CD%
echo Node.js: %NODE_VERSION%
rem npm is a .cmd file: it must be started with CALL, otherwise this script ends right after it
call npm --version
echo Launcher version: %APP_VERSION%
echo Result file: %EXE%
echo Full build output is saved to build-log.txt
echo.

if exist "node_modules\electron-builder\package.json" goto deps_ok
echo [1/3] Installing project dependencies. Internet connection is required...
call npm install --no-audit --no-fund
if errorlevel 1 goto failed
goto deps_done
:deps_ok
echo [1/3] Dependencies already installed.
:deps_done

echo.
echo [2/3] Running project tests...
call npm test
if errorlevel 1 goto tests_failed
goto tests_done
:tests_failed
echo.
echo [WARNING] Some tests failed. See the messages above.
choice /c YN /m "Build the installer anyway"
if errorlevel 2 goto failed
:tests_done

echo.
echo [3/3] Creating the Windows x64 installer. The first build downloads tools, it can take a few minutes...
set CSC_IDENTITY_AUTO_DISCOVERY=false
set MIRRORS=0
rem An old installer from a previous build must never be mistaken for the new one
if exist "%EXE%" del /f /q "%EXE%" >nul 2>nul
if exist "%EXE%" goto exe_locked

:build
if exist build-log.txt del build-log.txt >nul 2>nul
call :runbuild
if not errorlevel 1 goto built
findstr /i /c:"symbolic link" build-log.txt >nul 2>nul
if not errorlevel 1 goto symlink_help
if "%MIRRORS%"=="1" goto failed
findstr /i /c:"timeout" /c:"ECONNRESET" /c:"ENOTFOUND" /c:"getaddrinfo" /c:"TLS handshake" /c:"socket hang up" /c:"ETIMEDOUT" /c:"status code 403" /c:"status code 404" /c:"EAI_AGAIN" build-log.txt >nul 2>nul
if errorlevel 1 goto failed
echo.
echo Network problem while downloading the build tools. Trying again through a mirror...
set MIRRORS=1
set ELECTRON_BUILDER_BINARIES_MIRROR=https://npmmirror.com/mirrors/electron-builder-binaries/
set ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/
goto build

:built
if not exist "%EXE%" goto exe_missing
for %%A in ("%EXE%") do set EXE_SIZE=%%~zA
if %EXE_SIZE% LSS 30000000 goto exe_small
echo.
echo =====================================================
echo  DONE. Installer is ready:
echo  %CD%\%EXE%
echo  Size: %EXE_SIZE% bytes
echo =====================================================
start "" explorer /select,"%CD%\%EXE%"
goto end

:exe_missing
echo.
echo [WARNING] The build finished, but %EXE% was not found. Look into the release folder.
start "" explorer "%CD%\release"
goto end

:runbuild
where powershell >nul 2>nul
if errorlevel 1 goto plainbuild
powershell -NoProfile -ExecutionPolicy Bypass -Command "npm run dist:win 2>&1 | ForEach-Object { $_; Add-Content -LiteralPath 'build-log.txt' -Value ([string]$_) -Encoding UTF8 }; exit $LASTEXITCODE"
exit /b %errorlevel%
:plainbuild
call npm run dist:win > build-log.txt 2>&1
type build-log.txt
exit /b %errorlevel%

:symlink_help
echo.
echo =====================================================
echo  Windows does not allow creating symbolic links without extra rights.
echo  Fix it in one of two ways, then run this file again:
echo   1. Turn on Developer Mode: Settings - System - For developers.
echo   2. Or right-click build-windows.bat and choose "Run as administrator".
echo =====================================================
goto failed_quiet

:no_node
echo [ERROR] Node.js is not installed. Install Node.js 22 LTS or newer from https://nodejs.org/
goto failed_quiet
:no_npm
echo [ERROR] npm was not found. Reinstall Node.js with npm included.
goto failed_quiet
:old_node
echo [ERROR] Node.js 22 or newer is required. Detected: %NODE_VERSION%
goto failed_quiet
:no_icon
echo [ERROR] Missing build\icon.ico. The installer icon is required.
goto failed_quiet
:no_splash
echo [ERROR] Missing build\splash.bmp. It is shown while Setup.exe unpacks itself.
goto failed_quiet
:no_setup_files
echo [ERROR] The installer files are missing: ui-setup\index.html and src\setup\core.js.
echo         Unpack the whole project archive, do not copy single files.
goto failed_quiet
:exe_locked
echo [ERROR] Cannot delete the old %EXE%. Close it (or the folder in Explorer) and run this file again.
goto failed_quiet
:exe_small
echo.
echo [WARNING] %EXE% is only %EXE_SIZE% bytes, the build looks incomplete. See build-log.txt.
goto failed_quiet

:failed
echo.
echo =====================================================
echo  BUILD FAILED. Read the messages above.
echo  The full output is saved in:  %CD%\build-log.txt
echo  Send the last 40 lines of that file to the developer.
echo =====================================================
:failed_quiet
echo.
pause
exit /b 1

:end
echo.
pause
exit /b 0
