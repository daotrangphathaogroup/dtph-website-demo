-- Expose only the staff directory to the restricted backend role.
CREATE OR REPLACE VIEW management_contacts_config AS
 SELECT value FROM app_meta WHERE key='management_contacts';
REVOKE ALL ON management_contacts_config FROM PUBLIC;
DO $$
BEGIN
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='anon') THEN
  REVOKE ALL ON management_contacts_config FROM anon;
 END IF;
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN
  REVOKE ALL ON management_contacts_config FROM authenticated;
 END IF;
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='dtph_runtime') THEN
  GRANT SELECT ON management_contacts_config TO dtph_runtime;
 END IF;
END;
$$;
