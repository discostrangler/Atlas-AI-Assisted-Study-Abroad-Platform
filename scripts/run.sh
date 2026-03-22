#!/usr/bin/env bash
# Kill processes on common dev ports before starting uvicorn.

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

echo "Starting uvicorn on port 8000..."
source .venv/bin/activate
exec uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
