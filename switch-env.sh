#!/bin/bash
# ─────────────────────────────────────────────────────────
#  RecruitFlow — Environment Switch
#  Usage:
#    bash switch-env.sh test    → development (dummy data)
#    bash switch-env.sh uat     → HR testing  (clean)
#    bash switch-env.sh prod    → production  (clean)
# ─────────────────────────────────────────────────────────

ENV=$1

case $ENV in
  test)
    DB="recruitflow_test"
    LABEL="Development (dummy data)"
    ;;
  uat)
    DB="recruitflow_uat"
    LABEL="UAT — HR Testing (clean)"
    ;;
  prod)
    DB="recruitflow_prod"
    LABEL="Production (clean)"
    ;;
  *)
    echo "Usage: bash switch-env.sh [test|uat|prod]"
    echo ""
    echo "  test  → recruitflow_test  (dummy data)"
    echo "  uat   → recruitflow_uat   (clean — HR testing)"
    echo "  prod  → recruitflow_prod  (clean — live)"
    exit 1
    ;;
esac

# Update DB_NAME in .env
if [ -f .env ]; then
  sed -i.bak "s/^DB_NAME=.*/DB_NAME=${DB}/" .env
  rm -f .env.bak
  echo "✓ Switched to: $LABEL"
  echo "  DB_NAME=$DB"
  echo ""
  echo "Restarting backend..."
  docker compose restart backend
  echo "✓ Done — http://localhost:8080"
else
  echo "✗ .env file not found. Run: cp .env.example .env"
  exit 1
fi
