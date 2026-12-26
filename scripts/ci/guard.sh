#!/usr/bin/env bash
# Runs inside the daily-cards-production concurrency group before rules/hosting deploy.
# Outputs: go (true|false), live (deployed sha or empty), tested (last browser-tested sha or empty)
set -euo pipefail
url="https://daily-cards-8fe0b.web.app/v2/deployed.json?t=${GITHUB_RUN_ID:-0}-${GITHUB_RUN_ATTEMPT:-1}"
code=$(curl -sS -m 20 --retry 3 -o /tmp/live.json -w '%{http_code}' "$url")
live=''
tested=''
go=false
case "$code" in
  404)
    echo "::notice::No deployed.json on live yet (bootstrap deploy) — proceeding"
    go=true
    ;;
  200)
    live=$(jq -er .sha /tmp/live.json)
    tested=$(jq -r '.testedSha // ""' /tmp/live.json)
    if [ "${FORCE_DEPLOY:-false}" = "true" ]; then
      echo "::warning::FORCE_DEPLOY=true — deploying $GITHUB_SHA over live $live"
      go=true
    else
      status=$(gh api "repos/${GITHUB_REPOSITORY}/compare/${live}...${GITHUB_SHA}" -q .status)
      case "$status" in
        ahead)
          go=true
          ;;
        identical|behind)
          echo "::notice::Live ($live) already includes or supersedes $GITHUB_SHA ($status) — skipping deploy"
          ;;
        *)
          echo "::error::Commit $GITHUB_SHA has unexpected relationship ($status) to live $live"
          exit 1
          ;;
      esac
    fi
    ;;
  *)
    echo "::error::Failed to fetch live deployed.json (HTTP $code) — refusing to guess"
    exit 1
    ;;
esac
{
  echo "go=$go"
  echo "live=$live"
  echo "tested=$tested"
} >> "$GITHUB_OUTPUT"
