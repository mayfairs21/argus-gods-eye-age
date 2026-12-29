@echo off
cd /d "%~dp0"
py -3 --version >nul 2>nul
if not errorlevel 1 (
  py -3 tools\cycle.py --loop
) else (
  python tools\cycle.py --loop
)
echo Reload the Omniscope tab after the index is published.
pause
