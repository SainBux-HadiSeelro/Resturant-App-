@echo off
REM Start Restaurant POS: server on port 3002, then opens the browser.
REM First time: npm install, fill in .env, npm run db:migrate, npm run build
cd /d "%~dp0"
if not exist ".next\BUILD_ID" (
  echo Building for the first time...
  call npm run build || pause
)
start "" http://localhost:3002/
call npm start
pause
