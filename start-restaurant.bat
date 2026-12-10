@echo off
REM Restaurant POS chalayein: port 3002 par server, phir browser me khulta hai.
REM Pehli dafa: npm install, .env bharein, npm run db:migrate, npm run build
cd /d "%~dp0"
if not exist ".next\BUILD_ID" (
  echo Pehli dafa build ho raha hai...
  call npm run build || pause
)
start "" http://localhost:3002/
call npm start
pause
