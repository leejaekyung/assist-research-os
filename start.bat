@echo off
chcp 65001 >nul
cd /d "%~dp0app"
echo ============================================
echo   Research OS  -  http://localhost:3000
echo ============================================
echo.
if not exist .env.local (
  echo [!] app\.env.local not found. Copy app\.env.example to app\.env.local
  echo     and add your ANTHROPIC_API_KEY first.
  echo.
)
if not exist node_modules (
  echo Installing dependencies... (first run only)
  call npm install
)
start "" http://localhost:3000
npm run dev
