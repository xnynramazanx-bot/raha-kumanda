@echo off
chcp 65001 >nul
title RAHA Kumanda - kurulum dosyasi derleniyor
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "kurulum\derle.ps1"
pause
