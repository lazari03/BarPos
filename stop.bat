@echo off
title Bar POS - Stop
echo.
echo   ================================
echo        Bar POS - Duke u ndalur...
echo   ================================
echo.

:: Navigate to script directory
cd /d "%~dp0"
echo   Folder aktive: %CD%
echo.

:: Kill listener on port 3000 (BarPOS)
echo   Duke mbyllur proceset ne portin 3000...
for /f "tokens=5" %%a in ('netstat -aon ^| findstr ":3000 " ^| findstr "LISTENING"') do (
    echo   Duke mbyllur PID %%a...
    taskkill /F /PID %%a >nul 2>nul
)

:: Optional: stop ngrok if running
echo   Duke mbyllur ngrok (nese eshte aktiv)...
taskkill /F /IM ngrok.exe >nul 2>nul

:: Optional: ensure no Node left from this session
echo   Duke mbyllur node.exe (nese ka mbetur aktiv)...
taskkill /F /IM node.exe >nul 2>nul

echo.
echo   U krye. BarPOS dhe ngrok jane ndalur.
echo.
pause
