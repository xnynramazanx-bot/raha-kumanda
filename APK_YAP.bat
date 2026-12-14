@echo off
chcp 65001 >nul
title RAHA Kumanda - APK derleniyor
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "android\derle.ps1"
pause
