@echo off
chcp 65001 >nul
title Mustathmiry - مستثمري
echo.
echo ==========================================
echo   جاري تشغيل تطبيق مستثمري على جهازك...
echo   اترك هذه النافذة مفتوحة أثناء الاستخدام
echo ==========================================
echo.

cd /d "%~dp0"

where py >nul 2>nul
if %errorlevel%==0 (
  start "" http://localhost:8080
  py -m http.server 8080
  goto :end
)

where python >nul 2>nul
if %errorlevel%==0 (
  start "" http://localhost:8080
  python -m http.server 8080
  goto :end
)

where npx >nul 2>nul
if %errorlevel%==0 (
  start "" http://localhost:8080
  npx --yes serve -l 8080 .
  goto :end
)

echo لم يتم العثور على Python أو Node.js على جهازك.
echo يمكنك تشغيل التطبيق بدون أي برامج عبر رفع هذا المجلد على:
echo https://app.netlify.com/drop
echo.
pause

:end
