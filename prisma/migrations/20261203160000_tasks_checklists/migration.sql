-- Phase 4: Aufgaben, Schadensmeldungen, Checklisten.
-- Nur neue Spalten und Tabellen; bestehende Daten bleiben unverändert.
BEGIN;

-- AlterTable
ALTER TABLE "DutyType" ADD COLUMN     "checklistTemplateId" TEXT;

-- AlterTable
ALTER TABLE "ChecklistExecution" ADD COLUMN     "userId" TEXT;

-- AlterTable
ALTER TABLE "Task" ADD COLUMN     "createdById" TEXT;

-- CreateTable
CREATE TABLE "TaskComment" (
    "id" TEXT NOT NULL,
    "taskId" TEXT NOT NULL,
    "authorId" TEXT,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TaskComment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AttachmentContent" (
    "attachmentId" TEXT NOT NULL,
    "bytes" BYTEA NOT NULL,

    CONSTRAINT "AttachmentContent_pkey" PRIMARY KEY ("attachmentId")
);

-- CreateIndex
CREATE INDEX "TaskComment_taskId_createdAt_idx" ON "TaskComment"("taskId", "createdAt");

-- CreateIndex
CREATE INDEX "ChecklistExecution_userId_completedAt_idx" ON "ChecklistExecution"("userId", "completedAt");

-- CreateIndex
CREATE INDEX "ChecklistExecution_shiftId_idx" ON "ChecklistExecution"("shiftId");

-- CreateIndex
CREATE INDEX "Task_createdById_idx" ON "Task"("createdById");

-- AddForeignKey
ALTER TABLE "DutyType" ADD CONSTRAINT "DutyType_checklistTemplateId_fkey" FOREIGN KEY ("checklistTemplateId") REFERENCES "ChecklistTemplate"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChecklistExecution" ADD CONSTRAINT "ChecklistExecution_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Task" ADD CONSTRAINT "Task_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaskComment" ADD CONSTRAINT "TaskComment_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaskComment" ADD CONSTRAINT "TaskComment_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AttachmentContent" ADD CONSTRAINT "AttachmentContent_attachmentId_fkey" FOREIGN KEY ("attachmentId") REFERENCES "Attachment"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Inhalte begrenzen.
ALTER TABLE "TaskComment" ADD CONSTRAINT "TaskComment_body_length" CHECK (char_length(body) BETWEEN 1 AND 2000);
ALTER TABLE "AttachmentContent" ADD CONSTRAINT "AttachmentContent_size" CHECK (octet_length(bytes) BETWEEN 1 AND 3145728);

-- Wie alle App-Tabellen: kein Zugriff über die öffentliche Supabase-Data-API.
ALTER TABLE "TaskComment" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AttachmentContent" ENABLE ROW LEVEL SECURITY;
DO $privacy$
DECLARE
    api_role TEXT;
    table_name TEXT;
BEGIN
    FOREACH table_name IN ARRAY ARRAY['TaskComment', 'AttachmentContent'] LOOP
        FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
            IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = api_role) THEN
                EXECUTE format('REVOKE ALL PRIVILEGES ON TABLE %I.%I FROM %I',
                    current_schema(), table_name, api_role);
            END IF;
        END LOOP;
    END LOOP;
END;
$privacy$;

COMMIT;
