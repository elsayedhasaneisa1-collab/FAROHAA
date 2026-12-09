#!/usr/bin/env bash
# =============================================================================
# Push THIS project to the GitHub repository named FAROHAA on YOUR account.
# It completely replaces the remote contents on the main branch (force push,
# fresh history) and deletes every other remote branch — no old backup is kept.
#
# Run from the project root (/app in this workspace):
#
#   Option A — GitHub CLI (recommended):
#     gh auth login
#     bash scripts/push-to-farohaa.sh
#
#   Option B — Personal Access Token (classic token needs the "repo" scope):
#     GITHUB_TOKEN=ghp_xxxxxxxxxxxxxxxxxxxx bash scripts/push-to-farohaa.sh
#
# NOTE: the hosted workspace currently has NO GitHub credential, so this script
# must be run with your own authentication.
# =============================================================================
set -euo pipefail

REPO="FAROHAA"
BRANCH="main"

if command -v gh >/dev/null 2>&1 && gh auth status >/dev/null 2>&1; then
  OWNER="$(gh api user --jq .login)"
  # Create the repo if it does not exist yet (ignore "already exists" errors).
  gh repo create "$REPO" --public --description "فرحة ديجيتال — منصة هدايا رقمية تفاعلية بخمسة قوالب" >/dev/null 2>&1 || true
  git remote remove origin 2>/dev/null || true
  git remote add origin "https://github.com/${OWNER}/${REPO}.git"
  gh auth setup-git
else
  : "${GITHUB_TOKEN:?Set GITHUB_TOKEN to a GitHub PAT (repo scope), or run: gh auth login}"
  OWNER="$(curl -fsS -H "Authorization: Bearer ${GITHUB_TOKEN}" -H "Accept: application/vnd.github+json" https://api.github.com/user \
    | sed -n 's/.*"login": *"\([^"]*\)".*/\1/p' | head -n1)"
  [ -n "$OWNER" ] || { echo "Could not read the GitHub login from GITHUB_TOKEN."; exit 1; }

  curl -fsS -X POST \
    -H "Authorization: Bearer ${GITHUB_TOKEN}" \
    -H "Accept: application/vnd.github+json" \
    https://api.github.com/user/repos \
    -d "{\"name\":\"${REPO}\",\"description\":\"فرحة ديجيتال — منصة هدايا رقمية تفاعلية بخمسة قوالب\",\"private\":false}" >/dev/null 2>&1 || true

  git remote remove origin 2>/dev/null || true
  git remote add origin "https://x-access-token:${GITHUB_TOKEN}@github.com/${OWNER}/${REPO}.git"
fi

# The local branch already contains the full project tree as one fresh commit.
git branch -M "$BRANCH"
git push -f -u origin "$BRANCH"

# Remove any other remote branches so no previous files survive on GitHub.
for branch in $(git ls-remote --heads origin | awk '{print $2}' | sed 's#refs/heads/##' | grep -v "^${BRANCH}$"); do
  echo "Deleting old remote branch: $branch"
  git push origin --delete "$branch" || true
done

echo "Done. Repository is now exactly this project: https://github.com/${OWNER}/${REPO}"
