-- CreateIndex
CREATE INDEX "audit_logs_action_trgm" ON "audit_logs" USING GIN ("action" gin_trgm_ops);

-- CreateIndex
CREATE INDEX "audit_logs_entity_id_trgm" ON "audit_logs" USING GIN ("entity_id" gin_trgm_ops);

-- CreateIndex
CREATE INDEX "scans_rfid_number_trgm" ON "scans" USING GIN ("rfid_number" gin_trgm_ops);
