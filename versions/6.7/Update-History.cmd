@echo off
cd /d "%~dp0"
py -3 --version >nul 2>nul
if not errorlevel 1 (
  py -3 tools\cycle.py
) else (
  python tools\cycle.py
)
echo Reload the Omniscope tab after the index is published.
pause
