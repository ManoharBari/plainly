-- AlterTable
ALTER TABLE "SymptomSession"
ADD COLUMN "intakeJson" JSONB NOT NULL DEFAULT '{}',
ADD COLUMN "isEmergency" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "matchedRuleIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN "responseJson" JSONB,
ADD COLUMN "triageUrgency" TEXT NOT NULL DEFAULT 'LOW';

-- AlterTable
ALTER TABLE "KnowledgeItem"
ADD COLUMN "contraindications" JSONB NOT NULL DEFAULT '{}',
ADD COLUMN "isHerbal" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "reviewStatus" TEXT NOT NULL DEFAULT 'pending_review',
ADD COLUMN "reviewer" TEXT,
ADD COLUMN "remedyText" JSONB NOT NULL DEFAULT '{}',
ADD COLUMN "slug" TEXT NOT NULL DEFAULT '',
ADD COLUMN "source" TEXT NOT NULL DEFAULT 'TODO',
ADD COLUMN "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- CreateIndex
CREATE UNIQUE INDEX "KnowledgeItem_slug_key" ON "KnowledgeItem"("slug");

-- CreateIndex
CREATE INDEX "KnowledgeItem_reviewStatus_idx" ON "KnowledgeItem"("reviewStatus");
