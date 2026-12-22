#!/bin/bash
# Double-click on a Mac: opens docs/player.html in a clean app window (no tabs, no address bar). Works offline.
# The path is worked out from where this file is, so the whole folder can be moved or copied.
# Written for the old bash 3.2 that ships with macOS.
LC_ALL=C
dir=$(cd "$(dirname "$0")" && pwd)
file="$dir/docs/player.html"
if [ ! -f "$file" ]; then
  echo "找不到 docs/player.html，请把这个文件留在原来的文件夹里。"
  echo "docs/player.html non trovato: lasciare questo file nella sua cartella."
  exit 1
fi

# Chrome does not accept Chinese characters or spaces in --app, so encode the path byte by byte
url="file://"
for ((i = 0; i < ${#file}; i++)); do
  c="${file:$i:1}"
  case "$c" in
    [A-Za-z0-9/._~-]) url="$url$c" ;;
    *) n=$(printf '%d' "'$c"); url="$url$(printf '%%%02X' $((n & 255)))" ;;
  esac
done

for app in "Google Chrome" "Microsoft Edge" "Brave Browser" "Chromium"; do
  for base in /Applications "$HOME/Applications"; do
    if [ -d "$base/$app.app" ]; then
      open -na "$base/$app.app" --args "--app=$url"
      exit
    fi
  done
done
open "$file"   # none of them installed: default browser (Safari), as a normal page
