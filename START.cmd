@echo off
cd /d "%~dp0"
node --env-file=.env scripts/local.mjs start
if errorlevel 1 pause
