-- CreateTable
CREATE TABLE "attendance_schedules" (
    "id" UUID NOT NULL,
    "type_id" UUID NOT NULL,
    "starts_on" DATE NOT NULL,
    "weekdays" INTEGER[],
    "start_time" TEXT NOT NULL,
    "grace_minutes" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "attendance_schedules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "holidays" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "starts_on" DATE NOT NULL,
    "ends_on" DATE NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "holidays_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "attendance_schedules_type_id_starts_on_key" ON "attendance_schedules"("type_id", "starts_on");

-- CreateIndex
CREATE INDEX "holidays_starts_on_idx" ON "holidays"("starts_on");

-- AddForeignKey
ALTER TABLE "attendance_schedules" ADD CONSTRAINT "attendance_schedules_type_id_fkey" FOREIGN KEY ("type_id") REFERENCES "person_types"("id") ON DELETE CASCADE ON UPDATE CASCADE;
