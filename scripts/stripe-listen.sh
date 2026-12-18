#!/usr/bin/env bash
# Forwards Stripe test-mode webhooks to the local dev server.
#
# Without this running, a test payment succeeds in Stripe but the app never
# hears about it: no participant is created and /join/[token]/confirm keeps
# waiting. Run it next to `npm run dev`.
#
# The signing secret `stripe listen` uses is tied to the API key, so it matches
# STRIPE_WEBHOOK_SECRET in .env as long as both come from the same account.
set -euo pipefail

cd "$(dirname "$0")/.."

if ! command -v stripe >/dev/null 2>&1; then
  echo "Stripe CLI not found. Install it: brew install stripe/stripe-cli/stripe" >&2
  exit 1
fi

key=$(grep -E '^STRIPE_SECRET_KEY=' .env 2>/dev/null | head -1 | cut -d= -f2- | tr -d '"'"'"' ')
if [ -z "$key" ]; then
  echo "STRIPE_SECRET_KEY is missing from .env" >&2
  exit 1
fi
case "$key" in
  sk_test_*|rk_test_*) ;;
  *) echo "STRIPE_SECRET_KEY is not a test key; refusing to forward live events locally." >&2; exit 1 ;;
esac

port="${PORT:-3000}"
url="localhost:${port}/api/stripe/webhook"

# Connect events (account.updated, inscriptions) arrive on a separate
# stream, so they are forwarded to the same route.
STRIPE_API_KEY="$key" exec stripe listen --skip-update \
  --forward-to "$url" \
  --forward-connect-to "$url"
