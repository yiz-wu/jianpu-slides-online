@echo off
rem Double-click: opens docs\player.html in a clean app window (no tabs, no address bar). Works offline.
rem The path is worked out from where this file is, so the whole folder can be moved or copied.
set "JP_FILE=%~dp0docs\player.html"
start "" /min powershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -Command "$u=([uri]$env:JP_FILE).AbsoluteUri; $b=foreach($n in 'chrome','msedge'){foreach($r in 'HKCU:','HKLM:'){$p=(Get-ItemProperty ($r+'\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\'+$n+'.exe') -ErrorAction SilentlyContinue).'(default)'; if($p){$p=$p.Trim([char]34); if(Test-Path -LiteralPath $p){$p}}}}; if($b){Start-Process -FilePath @($b)[0] -ArgumentList ('--app='+$u)}else{Invoke-Item -LiteralPath $env:JP_FILE}"
