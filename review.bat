@echo off
rem Opens the review screen: watch a video, stop it, write what should change.
rem It keeps running in the background after this window closes.
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  wsl.exe bash -lic "node tools/review.mjs --as-is"
) else (
  node tools\review.mjs --as-is %*
)
if errorlevel 1 pause
