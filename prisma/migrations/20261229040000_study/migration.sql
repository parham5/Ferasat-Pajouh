CREATE TABLE "StudyActivity" (
 "userId" text NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
 day text NOT NULL, kind text NOT NULL, source text NOT NULL,
 PRIMARY KEY ("userId",day,kind,source)
);
