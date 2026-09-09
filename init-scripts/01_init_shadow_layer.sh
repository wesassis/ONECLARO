#!/usr/bin/env bash
set -euo pipefail

echo "ONECLARO | PostgreSQL 16 + TimescaleDB init script"

# Create the shadow layer schema
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<-EOSQL
    CREATE SCHEMA IF NOT EXISTS shadow_layer;
EOSQL

echo "ONECLARO | TimescaleDB schema initialized successfully"
