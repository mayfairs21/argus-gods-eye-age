@echo off
cd /d "%~dp0"
py -3 --version >nul 2>nul
if not errorlevel 1 (
  py -3 launch.py
  goto done
)
python --version >nul 2>nul
if not errorlevel 1 (
  python launch.py
  goto done
)
echo Install Python 3 from https://www.python.org/downloads/windows/ and start again.
:done
pause
