@echo off
REM "restaurant" database ka backup backups\ folder me (date ke naam se).
cd /d "%~dp0"
if not exist backups mkdir backups
set PGBIN=C:\Program Files\PostgreSQL\17\bin
for /f "tokens=2 delims==" %%a in ('wmic os get localdatetime /value') do set dt=%%a
set STAMP=%dt:~0,8%-%dt:~8,4%
echo PostgreSQL ka password poocha jaye to wahi dein jo .env me hai.
"%PGBIN%\pg_dump.exe" -h localhost -U postgres -F c -f "backups\restaurant-%STAMP%.backup" restaurant
if errorlevel 1 (echo Backup FAIL hua. & pause & exit /b 1)
echo Backup ban gaya: backups\restaurant-%STAMP%.backup
pause
