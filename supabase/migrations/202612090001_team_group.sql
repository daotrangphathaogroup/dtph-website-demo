-- Organizational policy: Vĩnh Cửu teams always belong to Đạo tràng.
-- A trigger also covers imports without granting the runtime role broader UPDATE rights.
CREATE OR REPLACE FUNCTION enforce_team_group() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
 IF btrim(NEW.profile_data->>'team') ~ '^0*[45]$'
    OR btrim(COALESCE(NULLIF(NEW.profile_data->>'address',''),NEW.address,NEW.area)) IN ('Trị An','Thị trấn Vĩnh An') THEN
  NEW."group" := 'congregation';
 END IF;
 RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS members_team_group ON members;
CREATE TRIGGER members_team_group BEFORE INSERT OR UPDATE ON members
FOR EACH ROW EXECUTE FUNCTION enforce_team_group();
UPDATE members SET "group"='congregation'
WHERE "group"<>'congregation' AND (
 btrim(profile_data->>'team') ~ '^0*[45]$'
 OR btrim(COALESCE(NULLIF(profile_data->>'address',''),address,area)) IN ('Trị An','Thị trấn Vĩnh An')
);
