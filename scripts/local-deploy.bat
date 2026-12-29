@echo off
chcp 65001 >nul
setlocal
set "ROOT=%~dp0.."
set "DESKTOP=%ROOT%\desktop"
set "ELECTRON_RUN_AS_NODE="

echo [SynChat] Local deployment / test launcher
echo.

if not exist "%DESKTOP%\node_modules" (
  echo [SynChat] Installing desktop dependencies...
  pushd "%DESKTOP%"
  call npm install --cache=.npmcache
  popd
  if errorlevel 1 goto :fail
)

echo [SynChat] Starting SynChat desktop (self-test mode: SYNCHAT_SELFTEST=1)...
pushd "%DESKTOP%"
if "%SYNCHAT_SELFTEST%"=="1" (
  call .\node_modules\.bin\electron.cmd . --no-sandbox --disable-gpu-sandbox --disable-gpu --disable-features=Vulkan
) else (
  call npm start
)
popd
if errorlevel 1 goto :fail

if "%SYNCHAT_SELFTEST%"=="1" (
  echo.
  echo [SynChat] Self-test report: %APPDATA%\synchat\selftest-result.json
  type "%APPDATA%\synchat\selftest-result.json"
)
exit /b 0

:fail
echo [SynChat] Failed. Check the output above.
exit /b 1
