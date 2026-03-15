@echo off
title Bar POS
echo.
echo   ================================
echo        Bar POS - Duke u hapur...
echo   ================================
echo.

:: Check if Node.js is installed
where node >nul 2>nul
if %errorlevel% neq 0 (
    echo   [GABIM] Node.js nuk u gjet!
    echo   Shkarko nga: https://nodejs.org
    echo.
    pause
    exit /b 1
)

:: Navigate to script directory
cd /d "%~dp0"
echo   Folder aktive: %CD%
echo.

:: Basic project sanity checks
if not exist "src\server.js" (
    echo   [GABIM] Nuk u gjet src\server.js ne kete folder.
    echo   Sigurohu qe po hap start.bat nga folderi i sakte i BarPOS.
    echo.
    pause
    exit /b 1
)

if not exist "public\js\app.js" (
    echo   [GABIM] Nuk u gjet public\js\app.js ne kete folder.
    echo   Ky duket si copy i paplote i BarPOS.
    echo.
    pause
    exit /b 1
)

:: Version hint: check for latest inventory sync features
findstr /i "updateInventoryMinQty rInventorySettings low-stock" "public\js\app.js" >nul
if %errorlevel% neq 0 (
    echo   [KUJDES] Ky copy mund te jete version i vjeter (nuk u gjeten feature te reja te inventory).
    echo   Nese nuk shihen ndryshimet, recopy folderin e plote BarPOS ne kete PC.
    echo.
)

:: Kill anything already running on port 3000
echo   Duke kontrolluar portin 3000...
for /f "tokens=5" %%a in ('netstat -aon ^| findstr ":3000 " ^| findstr "LISTENING"') do (
    echo   Duke mbyllur procesin e vjeter ne portin 3000 (PID: %%a^)...
    taskkill /F /PID %%a >nul 2>nul
)

echo   Duke nisur serverin...
echo.

:: Start the Node server in background
start /b "" node src\server.js

:: Wait for server to be ready
timeout /t 2 /nobreak >nul

:: Open browser locally
start "" http://localhost:3000

:: Check if ngrok exists (PATH or local file) and start tunnel
set "NGROK_CMD="
where ngrok >nul 2>nul
if %errorlevel%==0 set "NGROK_CMD=ngrok"
if "%NGROK_CMD%"=="" if exist "%~dp0ngrok.exe" set "NGROK_CMD=%~dp0ngrok.exe"

if not "%NGROK_CMD%"=="" (
    echo   Duke nisur ngrok tunnel...
    echo.
    echo   ================================
    echo   Prit pak - URL per aksess remote
    echo   do shfaqet ne dritaren e ngrok.
    echo   ================================
    echo.
    start "BarPOS ngrok" cmd /k "\"%NGROK_CMD%\" http 3000"
    timeout /t 3 /nobreak >nul
    echo   Dashboard: http://localhost:4040
    echo   URL publike merret nga dritarja e ngrok.
) else (
    echo   [INFO] ngrok nuk u gjet as ne PATH, as ne dosjen BarPOS.
    echo   Instalo ngrok ose shto ne PATH, pastaj provo perseri.
)

echo.
echo   Lokal:  http://localhost:3000
echo   Per ta mbyllur shtyp Ctrl+C ose mbyll kete dritare.
echo.

:: Keep window open
pause
