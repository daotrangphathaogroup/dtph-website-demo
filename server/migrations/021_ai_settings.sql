-- Dedicated encrypted AI configuration; runtime never receives access to app_meta.
CREATE TABLE IF NOT EXISTS ai_settings (
 id smallint PRIMARY KEY CHECK (id=1),
 value jsonb NOT NULL CHECK (jsonb_typeof(value)='object')
);
ALTER TABLE ai_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ai_settings FROM PUBLIC;
DO $$
BEGIN
 IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN REVOKE ALL ON ai_settings FROM anon; END IF;
 IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN REVOKE ALL ON ai_settings FROM authenticated; END IF;
 IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='dtph_runtime') THEN
  GRANT SELECT,INSERT,UPDATE ON ai_settings TO dtph_runtime;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname=current_schema() AND tablename='ai_settings' AND policyname='runtime_ai_settings') THEN
   CREATE POLICY runtime_ai_settings ON ai_settings TO dtph_runtime USING (id=1) WITH CHECK (id=1);
  END IF;
 END IF;
END $$;
