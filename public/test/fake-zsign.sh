#!/usr/bin/env sh
set -eu

out=""
dylib=""
pass=""

while [ "$#" -gt 0 ]; do
  case "$1" in
    -o)
      out="${2:-}"
      shift 2
      ;;
    -l)
      dylib="${2:-}"
      shift 2
      ;;
    -p)
      pass="${2:-}"
      shift 2
      ;;
    -k|-m|-z|-b)
      shift 2
      ;;
    -f)
      shift 1
      ;;
    *)
      shift 1
      ;;
  esac
done

if [ "$pass" = "wrong-password" ]; then
  echo "mac verify error: invalid password" >&2
  exit 1
fi

if [ -n "$dylib" ]; then
  if [ ! -s "$dylib" ]; then
    echo "error: dylib file missing or empty" >&2
    exit 1
  fi
  if printf '%s' "$dylib" | grep -q 'bad'; then
    echo "error: failed to inject dylib load command" >&2
    exit 1
  fi
fi

if [ -n "$out" ]; then
  mkdir -p "$(dirname "$out")"
  : > "$out"
fi

echo "signed ok"
