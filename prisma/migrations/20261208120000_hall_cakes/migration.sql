BEGIN;

CREATE TABLE "HallCake" (
    "id" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "teamId" TEXT,
    "bakerName" TEXT NOT NULL DEFAULT '',
    "revision" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "HallCake_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "HallCake_planId_fkey" FOREIGN KEY ("planId")
        REFERENCES "HallPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "HallCake_teamId_fkey" FOREIGN KEY ("teamId")
        REFERENCES "Team"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "HallCake_planId_position_key" ON "HallCake"("planId", "position");
CREATE INDEX "HallCake_teamId_idx" ON "HallCake"("teamId");

ALTER TABLE "HallCake" ENABLE ROW LEVEL SECURITY;
DO $privacy$
DECLARE
    api_role TEXT;
BEGIN
    FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = api_role) THEN
            EXECUTE format('REVOKE ALL PRIVILEGES ON TABLE %I.%I FROM %I',
                current_schema(), 'HallCake', api_role);
        END IF;
    END LOOP;
END;
$privacy$;

COMMIT;
