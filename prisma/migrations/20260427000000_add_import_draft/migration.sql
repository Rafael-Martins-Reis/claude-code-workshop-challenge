-- CreateEnum
CREATE TYPE "ImportDraftStatus" AS ENUM ('PENDING', 'COMMITTED', 'DISCARDED');

-- CreateTable
CREATE TABLE "import_draft" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "status" "ImportDraftStatus" NOT NULL DEFAULT 'PENDING',
    "rawRows" JSONB NOT NULL,
    "mapping" JSONB NOT NULL,
    "fileName" TEXT NOT NULL,
    "rowCount" INTEGER NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "import_draft_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "import_draft_userId_status_expiresAt_idx" ON "import_draft"("userId", "status", "expiresAt");

-- AddForeignKey
ALTER TABLE "import_draft" ADD CONSTRAINT "import_draft_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AlterTable Contact: drop old index on (userId, email) and create unique constraint
DROP INDEX IF EXISTS "Contact_userId_email_idx";

-- AddUniqueConstraint
ALTER TABLE "Contact" ADD CONSTRAINT "Contact_userId_email_key" UNIQUE ("userId", "email");
