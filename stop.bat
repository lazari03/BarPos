@echo off
title Bar POS - Stop
setlocal EnableExtensions EnableDelayedExpansion
echo.
echo   ================================
echo        Bar POS - Duke u ndalur...
echo   ================================
echo.

:: Navigate to script directory
cd /d "%~dp0"
echo   Folder aktive: %CD%
echo.

set "RUNTIME_DIR=%CD%\runtime"
set "PID_FILE=%RUNTIME_DIR%\barpos-server.pid"
set "NGROK_PID_FILE=%RUNTIME_DIR%\ngrok.pid"
set "SUPERVISOR_PID_FILE=%RUNTIME_DIR%\supervisor.pid"
set "STOP_FILE=%RUNTIME_DIR%\supervisor.stop"
set "NGROK_URL_FILE=%RUNTIME_DIR%\ngrok-url.txt"

if not exist "%RUNTIME_DIR%" mkdir "%RUNTIME_DIR%" >nul 2>nul
> "%STOP_FILE%" echo stop

call :kill_pid_from_file "%SUPERVISOR_PID_FILE%" "Supervisor"
call :kill_pid_from_file "%PID_FILE%" "BarPOS"
call :kill_pid_from_file "%NGROK_PID_FILE%" "ngrok"

echo   Duke kontrolluar portin 3000...
for /f "tokens=5" %%a in ('netstat -aon ^| findstr ":3000 " ^| findstr "LISTENING"') do (
    taskkill /F /PID %%a >nul 2>nul
)

if exist "%NGROK_URL_FILE%" del "%NGROK_URL_FILE%" >nul 2>nul

echo.
echo   U krye. Supervisori, BarPOS dhe ngrok jane ndalur.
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
