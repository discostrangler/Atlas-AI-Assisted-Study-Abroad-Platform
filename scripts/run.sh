#!/usr/bin/env bash
# Kill processes on common dev ports before starting the Django backend.

set -e
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(dirname "$SCRIPT_DIR")"
cd "$ROOT_DIR"

PORTS=(8000 8001 8002)
for port in "${PORTS[@]}"; do
  pid=$(lsof -ti ":$port" 2>/dev/null || true)
  if [ -n "$pid" ]; then
    echo "Killing process on port $port (PID: $pid)"
    kill -9 $pid 2>/dev/null || true
    sleep 1
  fi
done

echo "Starting Django backend on port 8000..."
source .venv/bin/activate
exec python backend/manage.py runserver 127.0.0.1:8000
