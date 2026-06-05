#!/bin/bash
set -e

echo "RecruitFlow — Initialising databases"

# NOTE: recruitflow_master is already created by POSTGRES_DB env var
# We just need to create the companies table and the demo database

# Create companies table in master (already exists)
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "recruitflow_master" <<-EOSQL
    CREATE TABLE IF NOT EXISTS companies (
        id         SERIAL PRIMARY KEY,
        slug       VARCHAR(50) UNIQUE NOT NULL,
        name       VARCHAR(200) NOT NULL,
        db_name    VARCHAR(100) UNIQUE NOT NULL,
        has_demo   BOOLEAN DEFAULT false,
        created_at TIMESTAMP DEFAULT NOW()
    );
    INSERT INTO companies (slug, name, db_name, has_demo)
    VALUES ('demo', 'Demo Company', 'rf_demo', true)
    ON CONFLICT (slug) DO NOTHING;
EOSQL
echo "  Master database ready"

# Create demo company database
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "recruitflow_master" <<-EOSQL
    CREATE DATABASE rf_demo;
    GRANT ALL PRIVILEGES ON DATABASE rf_demo TO $POSTGRES_USER;
EOSQL

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "rf_demo" \
    -f /docker-entrypoint-initdb.d/schema.sql

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "rf_demo" \
    -f /docker-entrypoint-initdb.d/seed.sql

echo "  Demo company ready with sample data"
echo "  RecruitFlow is ready — open http://localhost:8080"
