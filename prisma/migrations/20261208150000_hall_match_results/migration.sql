ALTER TABLE "HallMatch"
    ADD COLUMN "homeGoals" INTEGER,
    ADD COLUMN "guestGoals" INTEGER;

CREATE INDEX "HallMatch_number_idx" ON "HallMatch"("number");
