@echo off
REM Backs up the database into backups\ (named by date). Close Restaurant POS first;
REM While it runs, it makes a backup by itself every day.
cd /d "%~dp0"
node scripts\backup.mjs
pause
