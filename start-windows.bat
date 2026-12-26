@echo off
chcp 65001 >nul
title My Investment Advisor
echo.
echo ==========================================
echo   جاري تشغيل My Investment Advisor...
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
echo يمكنك فتح الموقع مباشرة عبر:
echo https://mohamedmalash-ai.github.io/mustathmiry/
echo.
pause

:end
