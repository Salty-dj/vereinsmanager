-- Phase 5: Veranstaltungen. Nachbereitung abschließen und Anlagezeitpunkt.
ALTER TABLE "Event" ADD COLUMN "closedAt" TIMESTAMP(3),
ADD COLUMN "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
