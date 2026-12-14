@echo off
chcp 65001 >nul
title RAHA Kumanda - dagitim ZIP hazirlaniyor
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "kurulum\derle.ps1"
pause
