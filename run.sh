#!/usr/bin/env bash
set -e

if ! command -v node >/dev/null 2>&1; then
  echo "[ERROR] Node.js 20+ is required."
  exit 1
fi

if [ ! -d "node_modules" ]; then
  echo "Installing dependencies..."
  npm install
fi

echo "Starting WinCrypt/88 at http://localhost:3000 ..."
npm run dev
