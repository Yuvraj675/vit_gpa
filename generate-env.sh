#!/usr/bin/env bash
set -eu
mkdir -p dist
find dist -maxdepth 1 -type f -delete
cp index.html style.css worksheet.js app.js sync.js dist/
node -e 'const fs=require("node:fs");fs.writeFileSync("dist/supabase-config.js","window.SUPABASE_CONFIG = "+JSON.stringify({url:process.env.SUPABASE_URL||"",anonKey:process.env.SUPABASE_ANON_KEY||""})+";\n")'
