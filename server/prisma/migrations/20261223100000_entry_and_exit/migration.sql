-- CreateEnum
CREATE TYPE "GateMode" AS ENUM ('CHECK', 'ENTRY', 'EXIT', 'BOTH');

-- CreateEnum
CREATE TYPE "ScanDirection" AS ENUM ('ENTRY', 'EXIT');

-- AlterEnum
ALTER TYPE "NotificationKind" ADD VALUE 'BLOCKED_LEFT';

-- AlterTable
ALTER TABLE "devices" ADD COLUMN     "mode" "GateMode" NOT NULL DEFAULT 'CHECK';

-- AlterTable
ALTER TABLE "scans" ADD COLUMN     "direction" "ScanDirection";

-- CreateTable
CREATE TABLE "presences" (
    "person_id" UUID NOT NULL,
    "entered_at" TIMESTAMPTZ(3) NOT NULL,
    "device_id" UUID,

    CONSTRAINT "presences_pkey" PRIMARY KEY ("person_id")
);

-- CreateIndex
CREATE INDEX "presences_entered_at_idx" ON "presences"("entered_at");

-- CreateIndex
CREATE INDEX "presences_device_id_idx" ON "presences"("device_id");

-- AddForeignKey
ALTER TABLE "presences" ADD CONSTRAINT "presences_person_id_fkey" FOREIGN KEY ("person_id") REFERENCES "people"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "presences" ADD CONSTRAINT "presences_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "devices"("id") ON DELETE SET NULL ON UPDATE CASCADE;
