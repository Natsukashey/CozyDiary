@echo off
chcp 65001 >nul
setlocal
set "AND_DIR=%~dp0"
if "%AND_DIR:~-1%"=="\" set "AND_DIR=%AND_DIR:~0,-1%"
for %%I in ("%AND_DIR%\..") do set "ROOT_DIR=%%~fI"
:: Ab v2.0 liegt android\ in <CozyDiary>\System\ - dann ist <CozyDiary> der Hauptordner
for %%I in ("%ROOT_DIR%") do if /I "%%~nxI"=="System" for %%J in ("%ROOT_DIR%\..") do set "ROOT_DIR=%%~fJ"
cd /d "%AND_DIR%"
title CozyDiary Android - APK Builder

set "NEED_DL="
set "KS_PW="
set "TOOLS=%ROOT_DIR%\cache\android-build"
set "JDK_DIR=%TOOLS%\jdk"
set "SDK_DIR=%TOOLS%\sdk"
set "CMDLINE=%SDK_DIR%\cmdline-tools\latest\bin\sdkmanager.bat"
set "JDK_URL=https://api.adoptium.net/v3/binary/latest/17/ga/windows/x64/jdk/hotspot/normal/eclipse?project=jdk"
set "SDK_URL=https://dl.google.com/android/repository/commandlinetools-win-11076708_latest.zip"

echo =====================================================
echo   CozyDiary Android - APK Builder
echo =====================================================
echo.
echo Baut die CozyDiary-App fuer dein Android-Handy (CozyDiary.apk).
echo Alles wird nur in den Ordner cache\android-build gelegt -
echo an deinem System wird nichts installiert.
echo.

where curl.exe >nul 2>&1
if errorlevel 1 goto :no_curl

:: ---------------- Java 17 ----------------
set "JAVA_HOME="
for /d %%D in ("%JDK_DIR%\jdk-17*") do set "JAVA_HOME=%%~fD"
if defined JAVA_HOME goto :have_jdk
set "NEED_DL=1"

:have_jdk
if not exist "%CMDLINE%" set "NEED_DL=1"
if not defined NEED_DL goto :tools_ready

echo Beim ersten Mal werden folgende Werkzeuge heruntergeladen:
echo   - Java 17 (Eclipse Temurin, Open Source)        ca. 190 MB
echo   - Android SDK Command-line Tools (Google)       ca. 150 MB
echo   - Android-Plattform 35 + Build-Tools (Google)   ca. 150 MB
echo   - Gradle + Bibliotheken beim ersten Bauen       ca. 600 MB
echo Gesamt etwa 1,1 GB, Dauer je nach Internet 10-20 Minuten.
echo Spaetere Builds brauchen keine Downloads mehr.
echo.
set "OK_DL="
set /p "OK_DL=Downloads jetzt starten? J/N: "
if /I not "%OK_DL%"=="J" if /I not "%OK_DL%"=="Y" goto :aborted
if not exist "%TOOLS%" mkdir "%TOOLS%"

if defined JAVA_HOME goto :dl_sdk
echo.
echo [1/5] Lade Java 17 ...
curl.exe -L --fail --progress-bar -o "%TOOLS%\jdk.zip" "%JDK_URL%"
if errorlevel 1 goto :dl_failed
if exist "%JDK_DIR%" rmdir /s /q "%JDK_DIR%"
powershell -NoProfile -ExecutionPolicy Bypass -Command "Expand-Archive -LiteralPath (Join-Path $env:TOOLS 'jdk.zip') -DestinationPath $env:JDK_DIR -Force"
if errorlevel 1 goto :unzip_failed
del /q "%TOOLS%\jdk.zip"
for /d %%D in ("%JDK_DIR%\jdk-17*") do set "JAVA_HOME=%%~fD"
if not defined JAVA_HOME goto :unzip_failed

:dl_sdk
if exist "%CMDLINE%" goto :sdk_licenses
echo.
echo [2/5] Lade Android SDK Command-line Tools ...
curl.exe -L --fail --progress-bar -o "%TOOLS%\cmdline.zip" "%SDK_URL%"
if errorlevel 1 goto :dl_failed
if exist "%TOOLS%\cmdline_tmp" rmdir /s /q "%TOOLS%\cmdline_tmp"
powershell -NoProfile -ExecutionPolicy Bypass -Command "Expand-Archive -LiteralPath (Join-Path $env:TOOLS 'cmdline.zip') -DestinationPath (Join-Path $env:TOOLS 'cmdline_tmp') -Force"
if errorlevel 1 goto :unzip_failed
if not exist "%SDK_DIR%\cmdline-tools" mkdir "%SDK_DIR%\cmdline-tools"
if exist "%SDK_DIR%\cmdline-tools\latest" rmdir /s /q "%SDK_DIR%\cmdline-tools\latest"
move "%TOOLS%\cmdline_tmp\cmdline-tools" "%SDK_DIR%\cmdline-tools\latest" >nul
rmdir /s /q "%TOOLS%\cmdline_tmp"
del /q "%TOOLS%\cmdline.zip"
if not exist "%CMDLINE%" goto :unzip_failed

:sdk_licenses
set "PATH=%JAVA_HOME%\bin;%PATH%"
echo.
echo [3/5] Android-SDK-Lizenzen
echo Google verlangt, dass du die Lizenzbedingungen des Android SDK selbst
echo bestaetigst. Sie werden gleich angezeigt - mit y bestaetigen oder mit n ablehnen.
echo.
pause
call "%CMDLINE%" --sdk_root="%SDK_DIR%" --licenses
echo.
echo [4/5] Installiere Android-Plattform 35 und Build-Tools ...
call "%CMDLINE%" --sdk_root="%SDK_DIR%" "platforms;android-35" "build-tools;35.0.0"
if errorlevel 1 goto :sdk_failed

:tools_ready
if not defined JAVA_HOME for /d %%D in ("%JDK_DIR%\jdk-17*") do set "JAVA_HOME=%%~fD"
set "PATH=%JAVA_HOME%\bin;%PATH%"
set "ANDROID_HOME=%SDK_DIR%"
set "ANDROID_SDK_ROOT=%SDK_DIR%"
set "SDK_FWD=%SDK_DIR:\=/%"
> "%AND_DIR%\local.properties" echo sdk.dir=%SDK_FWD%

:: ---------------- Signierschluessel (einmalig) ----------------
:: Schluessel aus dem alten Ordner android\ (bis v1.9) uebernehmen - NIE einen neuen erzeugen, wenn es ihn schon gibt
if not exist "%AND_DIR%\keystore.properties" if exist "%ROOT_DIR%\android\keystore.properties" if exist "%ROOT_DIR%\android\cozydiary-release.jks" (
    copy /Y "%ROOT_DIR%\android\cozydiary-release.jks" "%AND_DIR%\cozydiary-release.jks" >nul
    copy /Y "%ROOT_DIR%\android\keystore.properties" "%AND_DIR%\keystore.properties" >nul
    echo [OK] Deinen bisherigen App-Signierschluessel uebernommen.
)
if exist "%AND_DIR%\keystore.properties" goto :build
echo.
echo Erzeuge deinen persoenlichen App-Signierschluessel (einmalig) ...
for /f "usebackq delims=" %%P in (`powershell -NoProfile -Command "[guid]::NewGuid().ToString('N')+[guid]::NewGuid().ToString('N')"`) do set "KS_PW=%%P"
if not defined KS_PW goto :keystore_failed
"%JAVA_HOME%\bin\keytool.exe" -genkeypair -keystore "%AND_DIR%\cozydiary-release.jks" -storepass "%KS_PW%" -keypass "%KS_PW%" -alias cozydiary -keyalg RSA -keysize 2048 -validity 12000 -dname "CN=CozyDiary" >nul 2>&1
if errorlevel 1 goto :keystore_failed
> "%AND_DIR%\keystore.properties" echo storeFile=cozydiary-release.jks
>> "%AND_DIR%\keystore.properties" echo storePassword=%KS_PW%
>> "%AND_DIR%\keystore.properties" echo keyAlias=cozydiary
>> "%AND_DIR%\keystore.properties" echo keyPassword=%KS_PW%
echo [OK] Schluessel liegt in System\android\cozydiary-release.jks - bitte NICHT loeschen,
echo      sonst lassen sich spaetere App-Versionen nicht als Update installieren.

:build
echo.
echo [5/5] Baue CozyDiary.apk ... beim ersten Mal dauert das einige Minuten.
call "%AND_DIR%\gradlew.bat" assembleRelease --no-daemon
if errorlevel 1 goto :build_failed
if not exist "%AND_DIR%\app\build\outputs\apk\release\app-release.apk" goto :build_failed
copy /Y "%AND_DIR%\app\build\outputs\apk\release\app-release.apk" "%ROOT_DIR%\CozyDiary.apk" >nul
:: Versionsinfo fuer das automatische Update ueber den Handy-Sync
copy /Y "%AND_DIR%\app\build\outputs\apk\release\output-metadata.json" "%ROOT_DIR%\CozyDiary.apk.json" >nul

echo.
echo =====================================================
echo   FERTIG! Deine App liegt hier:
echo   %ROOT_DIR%\CozyDiary.apk
echo =====================================================
echo.
echo So kommt sie aufs Handy:
echo   1. CozyDiary.apk aufs Handy kopieren (USB-Kabel, Google Drive, Mail an dich).
echo   2. Auf dem Handy antippen und installieren.
echo      Android fragt evtl. nach "Unbekannte Apps installieren" - fuer die
echo      App, mit der du die Datei oeffnest, einmalig erlauben.
echo   3. CozyDiary oeffnen: "Neu auf diesem Handy starten" oder mit dem PC koppeln.
echo.
echo Schon installiert? Dann einfach CozyDiary am PC offen lassen und auf dem
echo Handy abgleichen - die App bietet das Update unter "Mehr" selbst an.
echo.
explorer /select,"%ROOT_DIR%\CozyDiary.apk"
pause
exit /b 0

:aborted
echo.
echo Abgebrochen - es wurde nichts heruntergeladen.
pause
exit /b 1

:no_curl
echo.
echo [FEHLER] curl.exe wurde nicht gefunden. Es ist ab Windows 10 Version 1803 enthalten.
pause
exit /b 1

:dl_failed
echo.
echo [FEHLER] Download fehlgeschlagen. Bitte Internetverbindung pruefen und erneut starten.
pause
exit /b 1

:unzip_failed
echo.
echo [FEHLER] Entpacken fehlgeschlagen. Bitte cache\android-build loeschen und erneut starten.
pause
exit /b 1

:sdk_failed
echo.
echo [FEHLER] Android-Plattform konnte nicht installiert werden.
echo Wurden die Lizenzen mit y bestaetigt? Dann bitte erneut starten.
pause
exit /b 1

:keystore_failed
echo.
echo [FEHLER] Signierschluessel konnte nicht erzeugt werden.
pause
exit /b 1

:build_failed
echo.
echo [FEHLER] Der Build ist fehlgeschlagen. Bitte die Meldungen oben kopieren
echo bzw. einen Screenshot machen und an Claude schicken.
pause
exit /b 1
