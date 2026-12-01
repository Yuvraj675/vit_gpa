#!/usr/bin/env bash
set -eu
mkdir -p dist
find dist -maxdepth 1 -type f -delete
cp index.html mark.svg style.css worksheet.js app.js sync.js dist/
if [[ -f .env.js && -z "${SUPABASE_URL:-}" && -z "${SUPABASE_ANON_KEY:-}" ]]; then
  cp .env.js dist/supabase-config.js
else
  node -e 'const fs=require("node:fs");fs.writeFileSync("dist/supabase-config.js","window.SUPABASE_CONFIG = "+JSON.stringify({url:process.env.SUPABASE_URL||"",anonKey:process.env.SUPABASE_ANON_KEY||""})+";\n")'
fi
cp dist/supabase-config.js dist/.env.js
