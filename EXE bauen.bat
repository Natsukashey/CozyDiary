@echo off
chcp 65001 >nul
setlocal
set "ROOT_DIR=%~dp0"
if "%ROOT_DIR:~-1%"=="\" set "ROOT_DIR=%ROOT_DIR:~0,-1%"
set "SYS_DIR=%ROOT_DIR%\System"
set "APP_DIR=%SYS_DIR%\app"
set "REL="
cd /d "%ROOT_DIR%"
title CozyDiary v5.0 - EXE bauen

echo =====================================================
echo   CozyDiary v5.0 - EXE bauen
echo =====================================================
echo.

if not exist "%APP_DIR%\cozy_diary.py" goto :missing_files
if not exist "%APP_DIR%\ui\index.html" goto :missing_files

:: Einmalig nach dem Update: Schluessel sichern, alte Dateien (mit Rueckfrage) aufraeumen
if exist "%SYS_DIR%\tools\aufraeumen.bat" call "%SYS_DIR%\tools\aufraeumen.bat" "%ROOT_DIR%"

set "PY_CMD="
py -3 -c "import sys" >nul 2>&1
if not errorlevel 1 set "PY_CMD=py -3"

if "%PY_CMD%"=="" (
    python -c "import sys" >nul 2>&1
    if not errorlevel 1 set "PY_CMD=python"
)

if "%PY_CMD%"=="" goto :no_python

echo Nutze Python: %PY_CMD%
echo Projekt-Ordner: %ROOT_DIR%
echo.

:: Gibt es schon eine EXE? Dann dieselbe Bauart nehmen und nicht nachfragen.
set "MODE="
if exist "%SYS_DIR%\dist\CozyDiary\CozyDiary.exe" set "MODE=1"
if not defined MODE if exist "%ROOT_DIR%\CozyDiary.exe" set "MODE=2"
if not defined MODE if exist "%ROOT_DIR%\dist\CozyDiary\CozyDiary.exe" set "MODE=1"
if not defined MODE goto :ask_mode
echo Vorhandene CozyDiary.exe gefunden - sie wird jetzt einfach aktualisiert.
echo   [W] Weiter (passiert automatisch in 8 Sekunden)
echo   [R] Stattdessen eine Release-Version zum Veroeffentlichen bauen
echo   [M] Auswahl-Menue anzeigen
choice /C WRM /N /T 8 /D W /M "Taste W, R oder M: "
if errorlevel 3 goto :ask_mode
if errorlevel 2 goto :ask_release
goto :mode_selected

:ask_mode
echo.
echo Waehle:
echo   [1] Ordner-Build  - EMPFOHLEN: startet sofort und ideal fuer Updates
echo   [2] Einzel-EXE    - eine einzelne portable EXE-Datei
echo   [3] Release-Version zum Veroeffentlichen - Discord, GitHub ...
echo.
set "MODE="
set /p "MODE=Auswahl 1, 2 oder 3, Enter = 1: "
if "%MODE%"=="" set "MODE=1"
if "%MODE%"=="3" goto :ask_release
if not "%MODE%"=="2" set "MODE=1"
goto :mode_selected

:ask_release
echo.
echo Wo moechtest du CozyDiary veroeffentlichen?
echo   [1] Allgemeiner Download - z. B. Discord, Google Drive, USB-Stick
echo   [2] GitHub-Release - zusaetzlich Pruefsummen, Release-Text und Quellcode
echo.
set "RTARGET="
set /p "RTARGET=Auswahl 1 oder 2, Enter = 1: "
set "REL=download"
if "%RTARGET%"=="2" set "REL=github"
set "MODE=1"

:mode_selected
if "%MODE%"=="2" goto :mode_onefile
set "PYI_MODE=--onedir"
set "OUT_EXE=%SYS_DIR%\dist\CozyDiary\CozyDiary.exe"
set "OUT_DIR=%SYS_DIR%\dist\CozyDiary"
goto :prep_venv

:mode_onefile
set "PYI_MODE=--onefile"
set "OUT_EXE=%ROOT_DIR%\CozyDiary.exe"
set "OUT_DIR=%ROOT_DIR%"

:prep_venv
if not exist "%ROOT_DIR%\cache" mkdir "%ROOT_DIR%\cache"

:: Laeuft CozyDiary.exe noch? Dann nur mit Zustimmung NORMAL schliessen (speichert & sperrt sicher)
tasklist /FI "IMAGENAME eq CozyDiary.exe" 2>nul | find /I "CozyDiary.exe" >nul
if errorlevel 1 goto :app_closed
echo.
echo CozyDiary.exe ist gerade geoeffnet und muss fuer den Build geschlossen werden.
echo Beim normalen Schliessen speichert CozyDiary alles und legt ein Backup an.
set "CLOSE_APP="
set /p "CLOSE_APP=CozyDiary jetzt normal schliessen? J/N, Enter = J: "
if "%CLOSE_APP%"=="" set "CLOSE_APP=J"
if /I not "%CLOSE_APP%"=="J" if /I not "%CLOSE_APP%"=="Y" goto :abort_running
taskkill /IM CozyDiary.exe >nul 2>&1
set /a WAITED=0
:wait_close
timeout /t 1 /nobreak >nul
tasklist /FI "IMAGENAME eq CozyDiary.exe" 2>nul | find /I "CozyDiary.exe" >nul
if errorlevel 1 goto :app_closed
set /a WAITED+=1
if %WAITED% LSS 15 goto :wait_close
goto :still_running

:app_closed

set "VENV_DIR=%ROOT_DIR%\cache\.build_venv"
set "VENV_PY=%VENV_DIR%\Scripts\python.exe"

echo.
echo [1/4] Pruefe isolierte Build-Umgebung...
if exist "%VENV_PY%" goto :check_pkgs
echo Erstelle neue Build-Umgebung in cache\.build_venv...
%PY_CMD% -m venv "%VENV_DIR%"
if errorlevel 1 goto :venv_failed

:check_pkgs
echo [2/4] Pruefe benoetigte Build-Pakete...
"%VENV_PY%" -c "import webview, PIL, PyInstaller; from cryptography.hazmat.primitives.kdf.argon2 import Argon2id" >nul 2>&1
if not errorlevel 1 goto :run_build

echo Installiere Pakete und PyInstaller einmalig - kann 1-2 Min. dauern...
"%VENV_PY%" -m pip install --upgrade pip >nul 2>&1
"%VENV_PY%" -m pip install --upgrade "pywebview>=5.0" "cryptography>=44" "pillow>=10.0" "pystray>=0.19" pyinstaller
if errorlevel 1 goto :pip_failed

:run_build
"%VENV_PY%" -c "import pystray" >nul 2>&1
if errorlevel 1 "%VENV_PY%" -m pip install "pystray>=0.19" >nul 2>&1
echo [3/4] Baue CozyDiary.exe mit allen benoetigten Modulen...
if exist "%ROOT_DIR%\cache\pyinstaller_build" rmdir /s /q "%ROOT_DIR%\cache\pyinstaller_build"
if exist "%ROOT_DIR%\cache\CozyDiary.spec" del /q "%ROOT_DIR%\cache\CozyDiary.spec"
if exist "%ROOT_DIR%\CozyDiary.spec" del /q "%ROOT_DIR%\CozyDiary.spec"

:: WICHTIG: Nicht aus dem Hauptordner bauen - dort liegt der Ordner "System", den PyInstaller sonst
:: faelschlich als Python-Paket "System" einpackt. Das verdeckt .NET (from System import ...) und
:: die EXE startet nicht ("You must have pythonnet installed").
pushd "%ROOT_DIR%\cache"
"%VENV_PY%" -m PyInstaller ^
    --noconfirm ^
    --clean ^
    --windowed ^
    %PYI_MODE% ^
    --name "CozyDiary" ^
    --icon "%APP_DIR%\icon.ico" ^
    --add-data "%APP_DIR%\ui;app\ui" ^
    --add-data "%APP_DIR%\icon.ico;app" ^
    --paths "%APP_DIR%" ^
    --collect-all webview ^
    --collect-all clr_loader ^
    --collect-all pythonnet ^
    --collect-all cryptography ^
    --hidden-import=webview.platforms.winforms ^
    --hidden-import=webview.platforms.edgechromium ^
    --hidden-import=pythonnet ^
    --hidden-import=clr ^
    --hidden-import=crypto_vault ^
    --hidden-import=remember ^
    --hidden-import=sync_server ^
    --hidden-import=sync_merge ^
    --hidden-import=qrcode_gen ^
    --hidden-import=spellcheck ^
    --hidden-import=netcheck ^
    --hidden-import=cryptography.hazmat.primitives.kdf.argon2 ^
    --hidden-import=pystray._win32 ^
    --exclude-module System ^
    --exclude-module Microsoft ^
    --exclude-module tkinter ^
    --exclude-module pydoc ^
    --exclude-module doctest ^
    --exclude-module numpy ^
    --exclude-module pandas ^
    --exclude-module matplotlib ^
    --exclude-module scipy ^
    --exclude-module PyQt5 ^
    --exclude-module PyQt6 ^
    --exclude-module PySide2 ^
    --exclude-module PySide6 ^
    --workpath "%ROOT_DIR%\cache\pyinstaller_build" ^
    --specpath "%ROOT_DIR%\cache" ^
    --distpath "%SYS_DIR%\dist" ^
    "%APP_DIR%\cozy_diary.py"
set "PYI_ERR=%ERRORLEVEL%"
popd

if not "%PYI_ERR%"=="0" goto :build_failed

if "%MODE%"=="2" (
    copy /Y "%SYS_DIR%\dist\CozyDiary.exe" "%ROOT_DIR%\CozyDiary.exe" >nul
    if errorlevel 1 goto :build_failed
)

if not exist "%OUT_EXE%" goto :build_failed
:: .NET Framework soll die mitgelieferten DLLs auch laden, wenn Windows sie als "aus dem Internet"
:: markiert hat (heruntergeladene ZIP) - sonst startet das Fenster bei Freunden nicht.
> "%OUT_EXE%.config" echo ^<?xml version="1.0" encoding="utf-8"?^>
>> "%OUT_EXE%.config" echo ^<configuration^>^<runtime^>^<loadFromRemoteSources enabled="true"/^>^</runtime^>^</configuration^>

echo [4/4] Raeume temporaere Build-Reste auf...
if exist "%ROOT_DIR%\cache\pyinstaller_build" rmdir /s /q "%ROOT_DIR%\cache\pyinstaller_build"
if exist "%ROOT_DIR%\cache\CozyDiary.spec" del /q "%ROOT_DIR%\cache\CozyDiary.spec"
if exist "%ROOT_DIR%\CozyDiary.spec" del /q "%ROOT_DIR%\CozyDiary.spec"

echo.
echo =====================================================
echo   FERTIG! Deine CozyDiary.exe liegt hier:
echo   %OUT_EXE%
echo =====================================================
echo.

:: Release-Version: Pakete zum Hochladen zusammenstellen
if not defined REL goto :shortcut_check
echo.
echo [Release] Stelle die Dateien zum Veroeffentlichen zusammen ...
"%VENV_PY%" "%SYS_DIR%\tools\make_release.py" --root "%ROOT_DIR%" --target %REL%
if errorlevel 1 goto :release_failed
explorer "%ROOT_DIR%\Release"
pause
exit /b 0

:shortcut_check
:: Desktop-Verknuepfung: gibt es sie schon, wird sie still aktualisiert - sonst wird gefragt
set "DESK_LNK="
for /f "usebackq delims=" %%D in (`powershell -NoProfile -Command "[Environment]::GetFolderPath('Desktop')"`) do set "DESK_LNK=%%D\CozyDiary.lnk"
if defined DESK_LNK if exist "%DESK_LNK%" goto :create_shortcut
set "MK_SHORTCUT="
set /p "MK_SHORTCUT=Soll eine Desktop-Verknuepfung erstellt werden? J/N, Enter = J: "
if "%MK_SHORTCUT%"=="" set "MK_SHORTCUT=J"
if /I "%MK_SHORTCUT%"=="J" goto :create_shortcut
if /I "%MK_SHORTCUT%"=="Y" goto :create_shortcut
goto :after_shortcut

:create_shortcut
set "COZY_EXE=%OUT_EXE%"
set "COZY_DIR=%OUT_DIR%"
set "COZY_ICO=%APP_DIR%\icon.ico"
powershell -NoProfile -ExecutionPolicy Bypass -Command "$dt=[Environment]::GetFolderPath('Desktop'); $lnk=Join-Path $dt 'CozyDiary.lnk'; $ws=New-Object -ComObject WScript.Shell; $s=$ws.CreateShortcut($lnk); $s.TargetPath=$env:COZY_EXE; $s.WorkingDirectory=$env:COZY_DIR; $s.IconLocation=$env:COZY_ICO; $s.Description='CozyDiary'; $s.Save(); Write-Host ('[OK] Desktop-Verknuepfung erstellt: ' + $lnk)"
if errorlevel 1 echo [HINWEIS] Desktop-Verknuepfung konnte nicht automatisch erstellt werden.

:after_shortcut
echo.
explorer /select,"%OUT_EXE%"
pause
exit /b 0

:missing_files
echo.
echo [FEHLER] Wichtige Programmdateien fehlen im Ordner "System\app\".
echo Bitte entpacke die komplette CozyDiary ZIP-Datei vollstaendig.
echo.
pause
exit /b 1

:abort_running
echo.
echo Build abgebrochen. Bitte CozyDiary zuerst selbst schliessen und dann neu starten.
echo.
pause
exit /b 1

:still_running
echo.
echo [HINWEIS] CozyDiary hat sich nicht innerhalb von 15 Sekunden geschlossen.
echo Bitte das Fenster selbst schliessen und "EXE bauen.bat" danach erneut starten.
echo Es wird NICHT gewaltsam beendet, damit keine Eintraege verloren gehen.
echo.
pause
exit /b 1

:no_python
echo.
echo [FEHLER] Python wurde nicht gefunden.
echo Bitte installiere Python 3.10+ von https://www.python.org/downloads/
echo und aktiviere "Add python.exe to PATH".
echo.
pause
exit /b 1

:venv_failed
echo.
echo [FEHLER] Virtuelle Build-Umgebung konnte nicht erstellt werden.
echo.
pause
exit /b 1

:pip_failed
echo.
echo [FEHLER] Paket-Installation fehlgeschlagen. Bitte Internetverbindung pruefen.
echo.
pause
exit /b 1

:release_failed
echo.
echo [FEHLER] Die Release-Dateien konnten nicht erstellt werden. Siehe Meldung oben.
echo.
pause
exit /b 1

:build_failed
echo.
echo [FEHLER] PyInstaller-Build ist fehlgeschlagen. Siehe Meldung oben.
echo.
pause
exit /b 1
