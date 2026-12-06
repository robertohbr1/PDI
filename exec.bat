@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"

title PDI Hub - Servidor Local

if not exist "node_modules" (
  echo [PDI Hub] Instalando dependencias...
  call npm install
  if errorlevel 1 (
    echo [PDI Hub] Erro ao instalar dependencias.
    pause
    exit /b 1
  )
)

if not exist "dist\server\server\index.js" goto :build
if not exist "dist\client\index.html" goto :build
goto :start_server

:build
echo [PDI Hub] Compilando aplicacao...
call npm run build
if errorlevel 1 (
  echo [PDI Hub] Erro ao compilar a aplicacao.
  pause
  exit /b 1
)

:start_server
set "PORT=3001"
set "URL=http://localhost:%PORT%"

echo [PDI Hub] Iniciando servidor em %URL% ...
echo [PDI Hub] Para encerrar, feche esta janela ou pressione Ctrl+C.

start "" /b powershell -NoProfile -Command "for ($i = 0; $i -lt 30; $i++) { try { $r = Invoke-WebRequest -Uri '%URL%/api/health' -UseBasicParsing -TimeoutSec 2; if ($r.StatusCode -eq 200) { Start-Process '%URL%'; exit 0 } } catch {}; Start-Sleep -Milliseconds 500 }"

node --no-warnings=ExperimentalWarning dist\server\server\index.js
if errorlevel 1 (
  echo.
  echo [PDI Hub] O servidor foi encerrado com erro. Verifique se a porta %PORT% ja esta em uso.
  pause
  exit /b 1
)
