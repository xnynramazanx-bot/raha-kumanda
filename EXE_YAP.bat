@echo off
chcp 65001 >nul
title RAHA Kumanda - EXE derleniyor
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "exe\derle.ps1"
pause
