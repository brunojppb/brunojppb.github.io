#!/usr/bin/env bash
# Creates a worktree for one task from the remote default branch and installs dependencies.
# Usage: create.sh <type>/<short-name>. The last line of stdout is the worktree path.
set -euo pipefail

branch="${1:-}"
if [[ ! "$branch" =~ ^[a-z]+/[a-z0-9][a-z0-9._-]*$ ]]; then
  echo "usage: create.sh <type>/<short-name>, for example fix/tag-counts" >&2
  exit 2
fi

common="$(git rev-parse --path-format=absolute --git-common-dir)"
main="$(dirname "$common")"
base="$(git symbolic-ref --quiet --short refs/remotes/origin/HEAD || echo origin/master)"
path="$(dirname "$main")/.worktrees/$(basename "$main")/${branch//\//-}"

git fetch --quiet origin "${base#origin/}" >&2
git worktree add --no-track -b "$branch" "$path" "$base" >&2

cd "$path"
if ! { mise install && mise exec -- pnpm install --frozen-lockfile; } >&2; then
  echo "The worktree exists at $path, but the install failed. Fix the install there." >&2
  exit 1
fi
echo "$path"
