@echo off
chcp 65001 >nul
title RAHA Kumanda
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js bulunamadi. https://nodejs.org adresinden kur. & pause & exit /b 1)
node server.js
pause
