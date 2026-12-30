ALTER TABLE "PushDevice" ADD COLUMN "retryAt" timestamptz, ADD COLUMN failures integer NOT NULL DEFAULT 0;
CREATE FUNCTION fp_end_push() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 DELETE FROM "PushDevice" WHERE "sessionId"=NEW.id;
 RETURN NEW;
END $$;
CREATE TRIGGER fp_end_device AFTER UPDATE OF "revokedAt" ON "Session"
 FOR EACH ROW WHEN (NEW."revokedAt" IS NOT NULL) EXECUTE FUNCTION fp_end_push();
