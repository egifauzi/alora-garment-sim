#!/usr/bin/env bash
set -uo pipefail

INPUT="$(cat || true)"

# Only gate normal model stop turns (NO_TOOL_CALL)
if ! printf '%s' "$INPUT" | grep -q '"terminationReason"[[:space:]]*:[[:space:]]*"NO_TOOL_CALL"'; then
  printf '{"decision":"allow"}\n'
  exit 0
fi

# Jump from .agents/scripts/ to workspace root
PROJECT_ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$PROJECT_ROOT"

if [ ! -f "package.json" ]; then
  printf '{"decision":"allow"}\n'
  exit 0
fi

if npm run typecheck >/dev/null 2>&1 && npm test -- --run >/dev/null 2>&1; then
  printf '{"decision":"allow"}\n'
  exit 0
else
  printf '{"decision":"continue","reason":"Alora Zero-Leak Gate failed: run npm run typecheck && npm test -- --run and fix all errors before stopping."}\n'
  exit 0
fi
