@echo off
cd /d "%~dp0"
node .\node_modules\vite\bin\vite.js --host 0.0.0.0 --port 5173 >> vite-preview.log 2>> vite-preview-error.log
