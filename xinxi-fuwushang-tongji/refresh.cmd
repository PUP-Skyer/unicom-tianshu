@echo off
cd /d "%~dp0"
python -X utf8 scripts/scan.py
python -X utf8 scripts/mobile.py
if exist node_modules\rsshub node scripts/forum.cjs
pause
