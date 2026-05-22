@echo off
title Audit Fiscal
setlocal enabledelayedexpansion

cd /d "%~dp0"

set "PORT=8080"

echo.
echo ===========================================
echo   Audit Fiscal - dev launcher
echo ===========================================
echo.

echo [1/3] Verificando porta %PORT%...
set "FOUND_PID="
for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":%PORT% " ^| findstr LISTENING') do (
    set "FOUND_PID=%%a"
)
if defined FOUND_PID (
    echo       Porta %PORT% ocupada pelo PID !FOUND_PID!. Encerrando...
    taskkill /F /PID !FOUND_PID! >nul 2>&1
    if errorlevel 1 (
        echo       Aviso: nao foi possivel encerrar o PID !FOUND_PID! ^(pode exigir admin^).
    ) else (
        echo       PID !FOUND_PID! encerrado.
    )
) else (
    echo       Porta %PORT% livre.
)

echo.
echo [2/3] Verificando dependencias...
if not exist "node_modules" (
    echo       node_modules ausente. Rodando npm install...
    call npm install
    if errorlevel 1 (
        echo.
        echo       ERRO: npm install falhou. Abortando.
        pause
        exit /b 1
    )
) else (
    echo       node_modules OK.
)

echo.
echo [3/3] Iniciando dev server...
echo.
call npm run dev

endlocal
