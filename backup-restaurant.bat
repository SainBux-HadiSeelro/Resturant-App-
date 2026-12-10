@echo off
REM "restaurant" database ka backup backups\ folder me (date ke naam se). User/password .env ke DATABASE_URL se.
cd /d "%~dp0"
if not exist backups mkdir backups
set PGBIN=C:\Program Files\PostgreSQL\17\bin
for /f "usebackq tokens=1,* delims==" %%a in (".env") do if /i "%%a"=="DATABASE_URL" set DBURL=%%b
if "%DBURL%"=="" (echo .env me DATABASE_URL nahi mila. & pause & exit /b 1)
for /f "tokens=2 delims==" %%a in ('wmic os get localdatetime /value') do set dt=%%a
set STAMP=%dt:~0,8%-%dt:~8,4%
"%PGBIN%\pg_dump.exe" -F c -f "backups\restaurant-%STAMP%.backup" "%DBURL%"
if errorlevel 1 (echo Backup FAIL hua. & pause & exit /b 1)
echo Backup ban gaya: backups\restaurant-%STAMP%.backup
pause
