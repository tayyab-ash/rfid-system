-- CreateEnum
CREATE TYPE "CardNews" AS ENUM ('PENDING', 'PAID', 'PRINTED', 'ASSIGNED', 'DELIVERED', 'LOST', 'CANCELLED');

-- CreateTable
CREATE TABLE "card_emails" (
    "id" UUID NOT NULL,
    "card_id" UUID NOT NULL,
    "news" "CardNews" NOT NULL,
    "note" TEXT,
    "tries" INTEGER NOT NULL DEFAULT 0,
    "send_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "card_emails_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "card_emails_send_at_idx" ON "card_emails"("send_at");

-- CreateIndex
CREATE INDEX "card_emails_card_id_idx" ON "card_emails"("card_id");

-- AddForeignKey
ALTER TABLE "card_emails" ADD CONSTRAINT "card_emails_card_id_fkey" FOREIGN KEY ("card_id") REFERENCES "cards"("id") ON DELETE CASCADE ON UPDATE CASCADE;

