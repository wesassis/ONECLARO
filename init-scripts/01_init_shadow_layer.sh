#!/usr/bin/env bash
set -euo pipefail

echo "ONECLARO | PostgreSQL 16 + TimescaleDB init script"

# Create the shadow layer schema
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<-EOSQL
    CREATE SCHEMA IF NOT EXISTS shadow_layer;

    CREATE TABLE IF NOT EXISTS shadow_layer.customer_journey_shadow (
        user_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        last_channel TEXT NOT NULL,
        current_state TEXT NOT NULL,
        emotional_score SMALLINT CHECK (emotional_score BETWEEN 0 AND 100),
        context_json JSONB DEFAULT '{}',
        updated_at TIMESTAMPTZ DEFAULT NOW()
    );

    -- Convert to hypertable for time-series metrics ingestion
    SELECT create_hypertable('shadow_layer.customer_journey_shadow', 'updated_at', if_not_exists => TRUE);

    CREATE INDEX IF NOT EXISTS idx_customer_journey_state ON shadow_layer.customer_journey_shadow(current_state);
    CREATE INDEX IF NOT EXISTS idx_customer_journey_jsonb ON shadow_layer.customer_journey_shadow USING GIN(context_json);

    CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
EOSQL

echo "ONECLARO | TimescaleDB schema initialized successfully"
