-- The preceding migration must commit the enum additions before using them here.
CREATE UNIQUE INDEX "RegistrationRequest_one_open_course" ON "RegistrationRequest" ("studentId","courseId")
WHERE status IN ('PENDING','COORDINATION','AWAITING_PAYMENT');
