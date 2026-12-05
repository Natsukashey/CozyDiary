@echo off
chcp 65001 >nul
setlocal
set "ROOT_DIR=%~dp0"
if "%ROOT_DIR:~-1%"=="\" set "ROOT_DIR=%ROOT_DIR:~0,-1%"
cd /d "%ROOT_DIR%"
title CozyDiary v2.3

set "APP_DIR=%ROOT_DIR%\System\app"
if not exist "%APP_DIR%\cozy_diary.py" goto :missing_files
if not exist "%ROOT_DIR%\cache" mkdir "%ROOT_DIR%\cache"

:: Einmalig nach dem Update: Schluessel sichern, alte Dateien (mit Rueckfrage) aufraeumen
if exist "%ROOT_DIR%\System\tools\aufraeumen.bat" call "%ROOT_DIR%\System\tools\aufraeumen.bat" "%ROOT_DIR%"

:: Eigene, abgeschottete Python-Umgebung (wird auch von "EXE bauen.bat" genutzt)
set "VENV_DIR=%ROOT_DIR%\cache\.build_venv"
set "VENV_PY=%VENV_DIR%\Scripts\python.exe"
set "VENV_PYW=%VENV_DIR%\Scripts\pythonw.exe"

if exist "%VENV_PY%" goto :check_pkgs

set "PY_CMD="
py -3 -c "import sys" >nul 2>&1
if not errorlevel 1 set "PY_CMD=py -3"
if "%PY_CMD%"=="" (
    python -c "import sys" >nul 2>&1
    if not errorlevel 1 set "PY_CMD=python"
)
if "%PY_CMD%"=="" goto :no_python

echo Richte einmalig eine eigene Python-Umgebung ein - cache\.build_venv ...
%PY_CMD% -m venv "%VENV_DIR%"
if errorlevel 1 goto :venv_failed

:check_pkgs
"%VENV_PY%" -c "import webview, PIL; from cryptography.hazmat.primitives.kdf.argon2 import Argon2id" >nul 2>&1
if not errorlevel 1 goto :launch_app

echo Installiere bzw. aktualisiere benoetigte Pakete - einmalig, ca. 1 Minute...
"%VENV_PY%" -m pip install --upgrade pip >nul 2>&1
"%VENV_PY%" -m pip install --upgrade "pywebview>=5.0" "cryptography>=44" "pillow>=10.0" "pystray>=0.19"
if errorlevel 1 goto :pip_failed

"%VENV_PY%" -c "import webview, PIL; from cryptography.hazmat.primitives.kdf.argon2 import Argon2id" >nul 2>&1
if errorlevel 1 goto :pip_failed

:launch_app
rem Optional: Symbol im Infobereich fuer den Hintergrund-Betrieb (CozyDiary laeuft auch ohne)
"%VENV_PY%" -c "import pystray" >nul 2>&1
if errorlevel 1 (
    echo Installiere einmalig das Infobereich-Symbol - pystray ...
    "%VENV_PY%" -m pip install "pystray>=0.19" >nul 2>&1
)
if exist "%VENV_PYW%" (
    start "" "%VENV_PYW%" "%APP_DIR%\cozy_diary.py"
    exit /b 0
)
"%VENV_PY%" "%APP_DIR%\cozy_diary.py"
if errorlevel 1 pause
exit /b 0

:missing_files
echo.
echo [FEHLER] System\app\cozy_diary.py fehlt. Bitte die komplette ZIP-Datei entpacken.
echo.
pause
exit /b 1

:no_python
echo.
echo [FEHLER] Python wurde nicht gefunden.
echo Bitte installiere Python 3.10+ von https://www.python.org/downloads/
echo und aktiviere bei der Installation "Add python.exe to PATH".
echo.
pause
exit /b 1

:venv_failed
echo.
echo [FEHLER] Die Python-Umgebung in cache\.build_venv konnte nicht erstellt werden.
echo.
pause
exit /b 1

:pip_failed
echo.
echo [FEHLER] Benoetigte Pakete konnten nicht installiert werden.
echo Bitte pruefe deine Internetverbindung und versuche es erneut.
echo.
pause
exit /b 1
