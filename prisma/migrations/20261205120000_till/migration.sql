-- AlterTable
ALTER TABLE "CashSession" ADD COLUMN     "closedById" TEXT,
ADD COLUMN     "eventId" TEXT,
ADD COLUMN     "expectedCents" INTEGER,
ADD COLUMN     "note" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "openedById" TEXT,
ADD COLUMN     "warehouseId" TEXT;

-- AlterTable
ALTER TABLE "Sale" ADD COLUMN     "cancelledById" TEXT,
ADD COLUMN     "givenCents" INTEGER,
ADD COLUMN     "sellerId" TEXT;

-- AlterTable
ALTER TABLE "FinanceTransaction" ADD COLUMN     "cashSessionId" TEXT,
ADD COLUMN     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- CreateIndex
CREATE INDEX "CashSession_closedAt_openedAt_idx" ON "CashSession"("closedAt", "openedAt");

-- CreateIndex
CREATE INDEX "Sale_cashSessionId_createdAt_idx" ON "Sale"("cashSessionId", "createdAt");

-- CreateIndex
CREATE INDEX "SaleItem_saleId_idx" ON "SaleItem"("saleId");

-- CreateIndex
CREATE INDEX "SaleItem_productId_idx" ON "SaleItem"("productId");

-- CreateIndex
CREATE INDEX "FinanceTransaction_cashSessionId_idx" ON "FinanceTransaction"("cashSessionId");

-- AddForeignKey
ALTER TABLE "CashSession" ADD CONSTRAINT "CashSession_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "Warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashSession" ADD CONSTRAINT "CashSession_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashSession" ADD CONSTRAINT "CashSession_openedById_fkey" FOREIGN KEY ("openedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashSession" ADD CONSTRAINT "CashSession_closedById_fkey" FOREIGN KEY ("closedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Sale" ADD CONSTRAINT "Sale_sellerId_fkey" FOREIGN KEY ("sellerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Sale" ADD CONSTRAINT "Sale_cancelledById_fkey" FOREIGN KEY ("cancelledById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FinanceTransaction" ADD CONSTRAINT "FinanceTransaction_cashSessionId_fkey" FOREIGN KEY ("cashSessionId") REFERENCES "CashSession"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Pro Lagerort ist höchstens eine Kasse gleichzeitig offen.
CREATE UNIQUE INDEX "CashSession_one_open_per_warehouse" ON "CashSession"("warehouseId") WHERE "closedAt" IS NULL;

ALTER TABLE "Sale" ADD CONSTRAINT "Sale_given_nonnegative" CHECK ("givenCents" IS NULL OR "givenCents" >= 0);
ALTER TABLE "CashSession" ADD CONSTRAINT "CashSession_expected_nonnegative" CHECK ("expectedCents" IS NULL OR "expectedCents" >= 0);
