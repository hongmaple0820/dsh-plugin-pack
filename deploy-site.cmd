@echo off
setlocal
node "%~dp0scripts\deploy-site.mjs" --target both %*
exit /b %ERRORLEVEL%
