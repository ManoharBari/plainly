-- AlterEnum
ALTER TYPE "ReportStatus" ADD VALUE 'ANALYSED';

-- AlterTable
ALTER TABLE "Analysis"
ADD COLUMN "language" "Language" NOT NULL DEFAULT 'en',
ADD COLUMN "modelVersion" TEXT NOT NULL DEFAULT 'deterministic',
ADD COLUMN "overallBand" TEXT NOT NULL DEFAULT 'NORMAL',
ADD COLUMN "payloadJson" JSONB NOT NULL DEFAULT '{}',
ADD COLUMN "promptVersion" TEXT NOT NULL DEFAULT 'explain.v1',
ADD COLUMN "ruleSetVersion" TEXT NOT NULL DEFAULT '1.0.0',
ADD COLUMN "translations" JSONB;
