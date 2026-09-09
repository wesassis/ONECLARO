-- ONECLARO | database/schema.sql — PostgreSQL table definitions
-- Represents the database schema at the head of Sprint 2 migrations.

-- 1. customer_journey_shadow
CREATE TABLE IF NOT EXISTS customer_journey_shadow (
    user_id UUID PRIMARY KEY,
    last_channel VARCHAR(255),
    current_intent VARCHAR(255),
    context_metadata JSONB DEFAULT '{}'::jsonb NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
    paperclip_ticket_id VARCHAR(255),
    customer_name VARCHAR(255),
    tenure_months INTEGER DEFAULT 0,
    active_contract_status VARCHAR(255)
);

-- 2. customer_profiles
CREATE TABLE IF NOT EXISTS customer_profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    external_id VARCHAR(150) UNIQUE,
    full_name VARCHAR(200) NOT NULL,
    email VARCHAR(255),
    phone VARCHAR(50),
    document_id VARCHAR(20),
    active_contract_status VARCHAR(50) DEFAULT 'active',
    tenure_months INTEGER DEFAULT 0,
    preferences JSONB DEFAULT '{}'::jsonb NOT NULL,
    metadata JSONB DEFAULT '{}'::jsonb NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL
);

-- Indexes for customer_profiles
CREATE INDEX IF NOT EXISTS idx_customer_profiles_external_id ON customer_profiles (external_id);
CREATE INDEX IF NOT EXISTS idx_customer_profiles_email ON customer_profiles (email);
CREATE INDEX IF NOT EXISTS idx_customer_profiles_document_id ON customer_profiles (document_id);
CREATE INDEX IF NOT EXISTS idx_customer_profiles_jsonb_meta ON customer_profiles USING gin (metadata);
CREATE INDEX IF NOT EXISTS idx_customer_profiles_jsonb_prefs ON customer_profiles USING gin (preferences);

-- 3. session_registry
CREATE TABLE IF NOT EXISTS session_registry (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id VARCHAR(200) UNIQUE NOT NULL,
    user_id UUID REFERENCES customer_profiles(id) ON DELETE SET NULL,
    channel VARCHAR(50) NOT NULL,
    status VARCHAR(20) DEFAULT 'active' NOT NULL,
    ip_address VARCHAR(50),
    user_agent TEXT,
    context JSONB DEFAULT '{}'::jsonb NOT NULL,
    last_intent VARCHAR(100),
    handoff_pending BOOLEAN DEFAULT false NOT NULL,
    handoff_reason TEXT,
    started_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
    last_activity TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
    ended_at TIMESTAMP WITH TIME ZONE
);

-- Indexes for session_registry
CREATE INDEX IF NOT EXISTS idx_session_registry_sid ON session_registry (session_id);
CREATE INDEX IF NOT EXISTS idx_session_registry_user_id ON session_registry (user_id);
CREATE INDEX IF NOT EXISTS idx_session_registry_status ON session_registry (status);
CREATE INDEX IF NOT EXISTS idx_session_registry_channel ON session_registry (channel);
CREATE INDEX IF NOT EXISTS idx_session_registry_last_activity ON session_registry (last_activity);
CREATE INDEX IF NOT EXISTS idx_session_registry_context_gin ON session_registry USING gin (context);
CREATE INDEX IF NOT EXISTS idx_session_registry_handoff_pending ON session_registry (handoff_pending) WHERE handoff_pending = true;

-- 4. cross_channel_ledger
CREATE TABLE IF NOT EXISTS cross_channel_ledger (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id VARCHAR(200),
    user_id UUID REFERENCES customer_profiles(id) ON DELETE SET NULL,
    source_channel VARCHAR(50) NOT NULL,
    target_channel VARCHAR(50),
    event_type VARCHAR(100) NOT NULL,
    event_data JSONB DEFAULT '{}'::jsonb NOT NULL,
    context_snapshot JSONB DEFAULT '{}'::jsonb NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL
);

-- Indexes for cross_channel_ledger
CREATE INDEX IF NOT EXISTS idx_ccl_session_id ON cross_channel_ledger (session_id);
CREATE INDEX IF NOT EXISTS idx_ccl_user_id ON cross_channel_ledger (user_id);
CREATE INDEX IF NOT EXISTS idx_ccl_event_type ON cross_channel_ledger (event_type);
CREATE INDEX IF NOT EXISTS idx_ccl_created_at ON cross_channel_ledger (created_at);
CREATE INDEX IF NOT EXISTS idx_ccl_source_channel ON cross_channel_ledger (source_channel);
CREATE INDEX IF NOT EXISTS idx_ccl_event_data_gin ON cross_channel_ledger USING gin (event_data);
CREATE INDEX IF NOT EXISTS idx_ccl_context_snapshot_gin ON cross_channel_ledger USING gin (context_snapshot);

-- 5. Triggers for 30-day data retention on cross_channel_ledger
CREATE OR REPLACE FUNCTION trg_retention_cross_channel_ledger()
RETURNS TRIGGER AS $$
BEGIN
    DELETE FROM cross_channel_ledger
    WHERE created_at < NOW() - INTERVAL '30 days';
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE TRIGGER enforce_30_day_retention
AFTER INSERT ON cross_channel_ledger
FOR EACH STATEMENT
EXECUTE FUNCTION trg_retention_cross_channel_ledger();
