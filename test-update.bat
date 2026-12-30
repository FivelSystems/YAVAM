@echo off
REM ===============================================================================
REM YAVAM Local Update Test Script
REM ===============================================================================
REM This script helps you verify the self-update functionality of YAVAM.
REM
REM HOW IT WORKS:
REM 1. It builds the application to ensure we have a fresh binary.
REM 2. It starts a local "Mock GitHub Server" (scripts/test_update_server.go).
REM    This server pretends to be GitHub and serves the local 'yavam.exe'
REM    as a new version "v9.9.9".
REM 3. It launches YAVAM with a special environment variable (YAVAM_UPDATE_URL)
REM    pointing to this local server instead of the real GitHub API.
REM
REM WHAT YOU SHOULD DO:
REM 1. Wait for the YAVAM window to open.
REM 2. You should see an "Update Available" modal immediately.
REM    (The mock server reports version v9.9.9, which is likely > your version)
REM 3. Click "Update Now".
REM 4. Observe the app closing.
REM 5. Watch for it to RESTART automatically.
REM
REM IF IT RESTARTS: The test is a SUCCESS.
REM ===============================================================================

echo [TEST] Step 1: Building application with a throwaway signing key...
REM The app only installs updates signed with the key it was built with. The real
REM private key exists only in CI, so this build trusts a key made for this run.
set KEY_DIR=%TEMP%\yavam-update-test
if not exist "%KEY_DIR%" mkdir "%KEY_DIR%"
go build -o "%KEY_DIR%\genkeys.exe" ./cmd/genkeys || goto :failed
pushd "%KEY_DIR%"
"%KEY_DIR%\genkeys.exe" > nul
popd
set /p TEST_PUBLIC_KEY=<"%KEY_DIR%\update.pub"
set /p UPDATER_PRIVATE_KEY=<"%KEY_DIR%\update.key"
set KEY_FLAG=-X yavam/pkg/updater.PublicKey=%TEST_PUBLIC_KEY%
wails build -ldflags "%KEY_FLAG%" || goto :failed
go run -ldflags "%KEY_FLAG%" ./cmd/sign-update build\bin\yavam.exe || goto :failed
set UPDATER_PRIVATE_KEY=
rmdir /s /q "%KEY_DIR%"

echo.
echo [TEST] Step 2: Starting Mock Update Server...
echo [INFO] This will open in a separate window.
start "YAVAM Mock Update Server" go run scripts\test_update_server.go

echo [TEST] Waiting 3 seconds for server to come alive...
ping -n 4 127.0.0.1 > nul

echo.
echo [TEST] Step 3: Launching YAVAM with YAVAM_UPDATE_URL configured...
set YAVAM_UPDATE_URL=http://localhost:8090

REM Launching the built binary
build\bin\yavam.exe

echo.
echo [TEST] Main process exited.
echo [TEST] If you performed an update, a new detached process should have appeared.
echo [TEST] Don't forget to close the Mock Server window when done!
pause
exit /b 0

:failed
echo [ERROR] Build failed. Fix errors and try again.
pause
exit /b 1
