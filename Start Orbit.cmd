@echo off
cd /d "%~dp0"
if not exist node_modules call npm.cmd ci
if not exist dist\index.html call npm.cmd run build
call npm.cmd start
pause
