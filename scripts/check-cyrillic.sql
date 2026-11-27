-- Sanity check for Cyrillic / Kazakh search (pg_trgm lives in the "extensions" schema).
-- Run: psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" -f scripts/check-cyrillic.sql
SELECT extensions.show_trgm('Иван Қасымов'), 'ИВАН' ILIKE '%иван%', lower('ҚАЗАҚША');
