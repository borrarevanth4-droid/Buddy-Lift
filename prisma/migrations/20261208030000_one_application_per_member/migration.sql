-- One application per job and member: a fast double tap could save the same application twice.
CREATE UNIQUE INDEX "applications_jobId_applicantId_key" ON "applications"("jobId", "applicantId");
