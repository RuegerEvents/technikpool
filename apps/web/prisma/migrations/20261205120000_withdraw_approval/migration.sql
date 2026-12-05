-- A lender takes back an approval it gave (ProductionItem.status = 'WITHDRAWN').
ALTER TABLE "ProductionItem" ADD COLUMN "withdrawnAt" TIMESTAMP(3),
ADD COLUMN "withdrawnById" TEXT,
ADD COLUMN "withdrawalReason" TEXT;

-- AddForeignKey
ALTER TABLE "ProductionItem" ADD CONSTRAINT "ProductionItem_withdrawnById_fkey" FOREIGN KEY ("withdrawnById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;
