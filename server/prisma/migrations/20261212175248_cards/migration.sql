-- CreateEnum
CREATE TYPE "DesignKind" AS ENUM ('CARD', 'VOUCHER');

-- CreateEnum
CREATE TYPE "CardStatus" AS ENUM ('PENDING', 'PRINTED', 'ASSIGNED', 'DELIVERED', 'LOST', 'CANCELLED');

-- CreateEnum
CREATE TYPE "CardPriority" AS ENUM ('LOW', 'NORMAL', 'HIGH', 'URGENT');

-- CreateEnum
CREATE TYPE "ReprintCause" AS ENUM ('LOST', 'DAMAGED', 'INSTITUTION');

-- CreateEnum
CREATE TYPE "VoucherStatus" AS ENUM ('PENDING', 'PAID', 'CANCELLED');

-- CreateTable
CREATE TABLE "designs" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "kind" "DesignKind" NOT NULL,
    "html" TEXT NOT NULL,
    "css" TEXT NOT NULL,
    "width_mm" DOUBLE PRECISION NOT NULL,
    "height_mm" DOUBLE PRECISION NOT NULL,
    "canvas_width" INTEGER NOT NULL,
    "version" UUID NOT NULL,
    "assets" TEXT[],
    "warnings" TEXT[],
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "designs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "card_types" (
    "id" UUID NOT NULL,
    "person_type_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "design_id" UUID,
    "reprint_fee" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "card_types_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cards" (
    "id" UUID NOT NULL,
    "card_number" TEXT NOT NULL,
    "person_id" UUID NOT NULL,
    "card_type_id" UUID NOT NULL,
    "status" "CardStatus" NOT NULL DEFAULT 'PENDING',
    "priority" "CardPriority" NOT NULL DEFAULT 'NORMAL',
    "reprint_cause" "ReprintCause",
    "notes" TEXT,
    "rfid_number" TEXT,
    "requested_by_id" UUID,
    "downloaded_at" TIMESTAMPTZ(3),
    "printed_at" TIMESTAMPTZ(3),
    "assigned_at" TIMESTAMPTZ(3),
    "delivered_at" TIMESTAMPTZ(3),
    "closed_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "cards_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vouchers" (
    "id" UUID NOT NULL,
    "number" SERIAL NOT NULL,
    "card_id" UUID NOT NULL,
    "amount" DECIMAL(10,2) NOT NULL,
    "currency" TEXT NOT NULL,
    "status" "VoucherStatus" NOT NULL DEFAULT 'PENDING',
    "reference" TEXT,
    "paid_at" TIMESTAMPTZ(3),
    "received_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "vouchers_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "designs_name_key" ON "designs"("name");

-- CreateIndex
CREATE UNIQUE INDEX "card_types_name_key" ON "card_types"("name");

-- CreateIndex
CREATE INDEX "card_types_person_type_id_idx" ON "card_types"("person_type_id");

-- CreateIndex
CREATE UNIQUE INDEX "cards_card_number_key" ON "cards"("card_number");

-- CreateIndex
CREATE UNIQUE INDEX "cards_rfid_number_key" ON "cards"("rfid_number");

-- CreateIndex
CREATE INDEX "cards_person_id_created_at_idx" ON "cards"("person_id", "created_at");

-- CreateIndex
CREATE INDEX "cards_card_type_id_idx" ON "cards"("card_type_id");

-- CreateIndex
CREATE INDEX "cards_status_priority_created_at_idx" ON "cards"("status", "priority", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "vouchers_number_key" ON "vouchers"("number");

-- CreateIndex
CREATE UNIQUE INDEX "vouchers_card_id_key" ON "vouchers"("card_id");

-- CreateIndex
CREATE INDEX "vouchers_status_created_at_idx" ON "vouchers"("status", "created_at");

-- AddForeignKey
ALTER TABLE "card_types" ADD CONSTRAINT "card_types_person_type_id_fkey" FOREIGN KEY ("person_type_id") REFERENCES "person_types"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "card_types" ADD CONSTRAINT "card_types_design_id_fkey" FOREIGN KEY ("design_id") REFERENCES "designs"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cards" ADD CONSTRAINT "cards_person_id_fkey" FOREIGN KEY ("person_id") REFERENCES "people"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cards" ADD CONSTRAINT "cards_card_type_id_fkey" FOREIGN KEY ("card_type_id") REFERENCES "card_types"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cards" ADD CONSTRAINT "cards_requested_by_id_fkey" FOREIGN KEY ("requested_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vouchers" ADD CONSTRAINT "vouchers_card_id_fkey" FOREIGN KEY ("card_id") REFERENCES "cards"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vouchers" ADD CONSTRAINT "vouchers_received_by_id_fkey" FOREIGN KEY ("received_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- A person can have only one card of each type on its way at a time
CREATE UNIQUE INDEX "cards_one_in_progress" ON "cards"("person_id", "card_type_id")
WHERE "status" IN ('PENDING', 'PRINTED', 'ASSIGNED');

-- A card that is ready or delivered always has a chip
ALTER TABLE "cards" ADD CONSTRAINT "cards_assigned_has_rfid"
CHECK ("status" NOT IN ('ASSIGNED', 'DELIVERED') OR "rfid_number" IS NOT NULL);
ALTER TABLE "cards" ADD CONSTRAINT "cards_rfid_uppercase" CHECK ("rfid_number" = upper("rfid_number"));
