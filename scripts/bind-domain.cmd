@echo off
setlocal
node "%~dp0bind-domain.mjs" %*
exit /b %ERRORLEVEL%
