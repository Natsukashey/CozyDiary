@echo off
:: Baut die CozyDiary-App fuer Android (CozyDiary.apk) - die eigentliche Arbeit macht System\android\build_apk.bat
setlocal
set "ROOT_DIR=%~dp0"
if "%ROOT_DIR:~-1%"=="\" set "ROOT_DIR=%ROOT_DIR:~0,-1%"
if not exist "%ROOT_DIR%\System\android\build_apk.bat" (
    echo [FEHLER] System\android\build_apk.bat fehlt. Bitte die komplette ZIP-Datei entpacken.
    pause
    exit /b 1
)
if exist "%ROOT_DIR%\System\tools\aufraeumen.bat" call "%ROOT_DIR%\System\tools\aufraeumen.bat" "%ROOT_DIR%"
call "%ROOT_DIR%\System\android\build_apk.bat"
