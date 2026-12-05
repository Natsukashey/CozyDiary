@echo off
:: CozyDiary - Umzug vom alten Ordner-Aufbau (bis v1.9) auf den neuen (ab v2.0)
:: Wird von den Start-Dateien im Hauptordner aufgerufen. Fasst data\, backups\ und exports\ NIE an.
setlocal
set "R=%~1"
if "%R%"=="" goto :eof

:: Hilfsordner cache\ im Explorer ausblenden (bleibt voll funktionsfaehig)
if exist "%R%\cache" attrib +h "%R%\cache" >nul 2>&1

:: 1) App-Signierschluessel IMMER zuerst sichern (nur kopieren, nichts loeschen)
if exist "%R%\android\cozydiary-release.jks" if not exist "%R%\System\android\cozydiary-release.jks" (
    copy /Y "%R%\android\cozydiary-release.jks" "%R%\System\android\cozydiary-release.jks" >nul
    if exist "%R%\android\keystore.properties" copy /Y "%R%\android\keystore.properties" "%R%\System\android\keystore.properties" >nul
)

:: 2) Alte Programmdateien vorhanden?
set "OLD="
if exist "%R%\app\cozy_diary.py" set "OLD=1"
if exist "%R%\android\build.gradle" set "OLD=1"
if exist "%R%\start_diary.bat" set "OLD=1"
if exist "%R%\build_exe.bat" set "OLD=1"
if exist "%R%\dist\CozyDiary" set "OLD=1"
if not defined OLD goto :eof
if exist "%R%\cache\.alte_dateien_behalten" goto :eof

echo.
echo -----------------------------------------------------
echo  Aufraeumen nach dem Update auf CozyDiary 2.0
echo -----------------------------------------------------
echo  Die alten Programmdateien liegen noch im Hauptordner:
echo    app\  android\  dist\  start_diary.bat  build_exe.bat
echo    CHANGELOG.md  SYNC_PROTOKOLL.md
echo  Sie werden nicht mehr gebraucht - alles Neue liegt in System\.
echo.
echo  Dein Tagebuch (data\, backups\, exports\) bleibt unangetastet.
echo  Dein App-Signierschluessel wurde nach System\android\ kopiert.
echo.

:: Schluessel wirklich angekommen? Sonst NICHTS loeschen.
if exist "%R%\android\cozydiary-release.jks" if not exist "%R%\System\android\cozydiary-release.jks" (
    echo [HINWEIS] Der Signierschluessel konnte nicht kopiert werden - es wird nichts geloescht.
    goto :eof
)

:: Laeuft CozyDiary noch (auch unsichtbar, z. B. alte Version aus dem Autostart)?
set "RUNNING="
tasklist /FI "IMAGENAME eq CozyDiary.exe" 2>nul | find /I "CozyDiary.exe" >nul
if not errorlevel 1 set "RUNNING=1"
if exist "%R%\cache\instance.json" (
    powershell -NoProfile -Command "try { $p = (Get-Content -Raw '%R%\cache\instance.json' | ConvertFrom-Json).pid; if (Get-Process -Id $p -ErrorAction Stop) { exit 1 } } catch {}; exit 0" >nul 2>&1
    if errorlevel 1 set "RUNNING=1"
)
if defined RUNNING (
    echo [HINWEIS] CozyDiary laeuft gerade noch ^(evtl. unsichtbar im Hintergrund^).
    echo           Bitte erst beenden ^(Rechtsklick aufs Symbol unten rechts - Beenden^),
    echo           dann wird beim naechsten Start erneut gefragt.
    goto :eof
)

set "ANS="
set /p "ANS=Alte Dateien jetzt loeschen? J = ja, N = nie wieder fragen, Enter = spaeter: "
if /I "%ANS%"=="N" (
    if not exist "%R%\cache" mkdir "%R%\cache"
    echo behalten> "%R%\cache\.alte_dateien_behalten"
    echo OK, die alten Dateien bleiben liegen.
    goto :eof
)
if /I not "%ANS%"=="J" if /I not "%ANS%"=="Y" goto :eof

if exist "%R%\app" rmdir /s /q "%R%\app"
if exist "%R%\android" rmdir /s /q "%R%\android"
if exist "%R%\dist" rmdir /s /q "%R%\dist"
if exist "%R%\start_diary.bat" del /q "%R%\start_diary.bat"
if exist "%R%\build_exe.bat" del /q "%R%\build_exe.bat"
if exist "%R%\CHANGELOG.md" del /q "%R%\CHANGELOG.md"
if exist "%R%\SYNC_PROTOKOLL.md" del /q "%R%\SYNC_PROTOKOLL.md"
echo [OK] Aufgeraeumt.
echo      Falls du die EXE nutzt: einmal "EXE bauen.bat" starten - das baut sie neu
echo      und erneuert auch deine Desktop-Verknuepfung.
echo.
goto :eof
