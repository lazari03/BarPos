@echo off
title Bar POS
setlocal EnableExtensions EnableDelayedExpansion
echo.
echo   ================================
echo        Bar POS - Duke u hapur...
echo   ================================
echo.


:: Start PostgreSQL service (edit service name if needed)
set "PG_SERVICE=postgresql-x64-15"
sc query "%PG_SERVICE%" | find "RUNNING" >nul 2>nul
if %errorlevel% neq 0 (
    echo   Duke nisur PostgreSQL...
    net start "%PG_SERVICE%" >nul 2>nul
    if %errorlevel% neq 0 (
        echo   [GABIM] PostgreSQL nuk u nis dot!
        echo   Kontrollo nese PostgreSQL eshte i instaluar dhe shiko emrin e sakte te sherbimit.
        echo   Mund te gjesh emrin me komanden: sc query type= service ^| findstr /I postgre
        echo.
        pause
        exit /b 1
    )
    echo   PostgreSQL u nis me sukses.
) else (
    echo   PostgreSQL eshte aktiv.
)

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

set "RUNTIME_DIR=%CD%\runtime"
set "LOG_DIR=%RUNTIME_DIR%\logs"
set "PID_FILE=%RUNTIME_DIR%\barpos-server.pid"
set "NGROK_PID_FILE=%RUNTIME_DIR%\ngrok.pid"
set "SUPERVISOR_PID_FILE=%RUNTIME_DIR%\supervisor.pid"
set "STOP_FILE=%RUNTIME_DIR%\supervisor.stop"
set "NGROK_URL_FILE=%RUNTIME_DIR%\ngrok-url.txt"
set "SUPERVISOR_SCRIPT=%CD%\scripts\windows-supervisor.ps1"

if not exist "%RUNTIME_DIR%" mkdir "%RUNTIME_DIR%" >nul 2>nul
if not exist "%LOG_DIR%" mkdir "%LOG_DIR%" >nul 2>nul

:: Basic project sanity checks
if not exist "src\server.js" (
    echo   [GABIM] Nuk u gjet src\server.js ne kete folder.
    echo   Sigurohu qe po hap start.bat nga folderi i sakte i BarPOS.
    echo.
    pause
    exit /b 1
)

if not exist "public\index.html" (
    echo   [GABIM] Nuk u gjet public\index.html ne kete folder.
    echo   Ky duket si copy i paplote i BarPOS.
    echo.
    pause
    exit /b 1
)

if not exist "%SUPERVISOR_SCRIPT%" (
    echo   [GABIM] Nuk u gjet scripts\windows-supervisor.ps1.
    echo.
    pause
    exit /b 1
)

if exist "%STOP_FILE%" del "%STOP_FILE%" >nul 2>nul
if exist "%NGROK_URL_FILE%" del "%NGROK_URL_FILE%" >nul 2>nul

call :kill_pid_from_file "%SUPERVISOR_PID_FILE%" "Supervisor"
call :kill_pid_from_file "%PID_FILE%" "BarPOS"
call :kill_pid_from_file "%NGROK_PID_FILE%" "ngrok"

echo   Duke kontrolluar portin 3000...
for /f "tokens=5" %%a in ('netstat -aon ^| findstr ":3000 " ^| findstr "LISTENING"') do (
    taskkill /F /PID %%a >nul 2>nul
)

echo   Duke nisur supervisorin...
echo.

set "SUPERVISOR_PID="
for /f %%i in ('powershell -NoProfile -ExecutionPolicy Bypass -Command "$p = Start-Process -FilePath 'powershell.exe' -ArgumentList '-NoProfile','-ExecutionPolicy','Bypass','-File','%SUPERVISOR_SCRIPT%','-RootDir','%CD%' -WorkingDirectory '%CD%' -WindowStyle Hidden -PassThru; $p.Id"') do (
    set "SUPERVISOR_PID=%%i"
)

if not defined SUPERVISOR_PID (
    echo   [GABIM] Supervisori nuk u nis.
    echo   Kontrollo log-et:
    echo   %LOG_DIR%\supervisor.log
    echo.
    pause
    exit /b 1
)

> "%SUPERVISOR_PID_FILE%" echo !SUPERVISOR_PID!
echo   Supervisor PID: !SUPERVISOR_PID!
echo   Log-et:
echo   %LOG_DIR%\supervisor.log
echo   %LOG_DIR%\server.out.log
echo   %LOG_DIR%\server.err.log
echo.

set "SERVER_READY="
for /l %%i in (1,1,15) do (
    powershell -NoProfile -ExecutionPolicy Bypass -Command "try { $r = Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:3000/' -TimeoutSec 2; if ($r.StatusCode -ge 200) { exit 0 } } catch { exit 1 }"
    if !errorlevel! equ 0 (
        set "SERVER_READY=1"
        goto :server_ready
    )
    timeout /t 1 /nobreak >nul
)

:server_ready
if defined SERVER_READY (
    start "" http://localhost:3000
) else (
    echo   [INFO] Serveri po starton. Provo http://localhost:3000 pas pak.
)

set "NGROK_URL="
for /l %%i in (1,1,8) do (
    if exist "%NGROK_URL_FILE%" (
        set /p NGROK_URL=<"%NGROK_URL_FILE%"
        if defined NGROK_URL goto :ngrok_ready
    )
    timeout /t 1 /nobreak >nul
)

:ngrok_ready
if defined NGROK_URL (
    echo   URL publike: !NGROK_URL!
    echo   URL u ruajt ne: %NGROK_URL_FILE%
) else (
    echo   [INFO] Nese ngrok eshte i instaluar, supervisori do ta mbaje aktiv.
    echo   Kontrollo me vone:
    echo   %NGROK_URL_FILE%
)

echo.
echo   Lokal:  http://localhost:3000
echo   Supervisori po punon ne background.
echo   Nese node ose ngrok ndalen, do te nisen perseri automatikisht.
echo   Per ta ndalur perdor stop.bat
echo.

pause
exit /b 0

:kill_pid_from_file
set "PID_PATH=%~1"
set "PID_NAME=%~2"
set "FOUND_PID="
if exist "%PID_PATH%" (
    set /p FOUND_PID=<"%PID_PATH%"
    if defined FOUND_PID (
        echo   Duke mbyllur %PID_NAME% PID !FOUND_PID!...
        taskkill /F /PID !FOUND_PID! >nul 2>nul
    )
    del "%PID_PATH%" >nul 2>nul
)
exit /b 0
