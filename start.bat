@echo off
title Life Coach AI
color 0A

echo.
echo  =========================================
echo   Life Coach AI  -  Starting up...
echo  =========================================
echo.

:: Move to the folder containing this .bat file
cd /d "%~dp0"

:: Check for Node.js
where node >nul 2>&1
if %errorlevel% neq 0 (
    echo  ERROR: Node.js not found.
    echo.
    echo  Please install it from https://nodejs.org
    echo  Then double-click start.bat again.
    echo.
    pause
    exit /b 1
)

for /f "tokens=*" %%v in ('node --version') do set NODE_VER=%%v
echo  OK  Node.js %NODE_VER% found

:: Install dependencies on first run / if node_modules is missing
if not exist "node_modules" (
    echo.
    echo  Installing dependencies - please wait...
    echo.
    call npm install --loglevel=error
    if %errorlevel% neq 0 (
        echo.
        echo  ERROR: npm install failed. Check your internet connection.
        echo.
        pause
        exit /b 1
    )
    echo  OK  Dependencies installed
)

echo.
echo  Starting server on http://localhost:3000
echo.
echo  Close this window to stop the server.
echo.

:: Open browser after a short delay
start "" /b cmd /c "ping 127.0.0.1 -n 3 >nul & start http://localhost:3000"

:: Run the server (keeps this window open)
node server.js

echo.
echo  Server stopped. Press any key to close.
pause >nul
