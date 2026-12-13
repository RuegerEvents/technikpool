-- AlterTable
ALTER TABLE "Asset" ADD COLUMN "insured" BOOLEAN;

-- CreateTable
CREATE TABLE "OrgInsuranceExclusion" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OrgInsuranceExclusion_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "OrgInsuranceExclusion_organizationId_productId_key" ON "OrgInsuranceExclusion"("organizationId", "productId");

-- AddForeignKey
ALTER TABLE "OrgInsuranceExclusion" ADD CONSTRAINT "OrgInsuranceExclusion_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrgInsuranceExclusion" ADD CONSTRAINT "OrgInsuranceExclusion_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;
