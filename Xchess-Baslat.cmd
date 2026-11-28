@echo off
title Xchess
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js bulunamadi. https://nodejs.org adresinden kur. & pause & exit /b 1)
if not exist "public\vendor\pieces\staunty\wK.svg" (echo Kurulum yapiliyor... & call npm install --no-audit --no-fund || (pause & exit /b 1))
start "" http://localhost:3000
node server.js
pause
