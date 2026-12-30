CREATE FUNCTION fp_signal() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 PERFORM pg_notify('fp_inbox', NEW."userId");
 RETURN NEW;
END $$;
CREATE TRIGGER fp_inbox_insert AFTER INSERT ON "Notification" FOR EACH ROW EXECUTE FUNCTION fp_signal();
CREATE TABLE "PushDevice" (
 "sessionId" text PRIMARY KEY REFERENCES "Session"(id) ON DELETE CASCADE,
 endpoint text NOT NULL UNIQUE, subscription jsonb NOT NULL,
 "lastSent" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX "Notification_userId_createdAt_idx" ON "Notification"("userId","createdAt");
