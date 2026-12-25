-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "tr_students" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL DEFAULT 'default-org',
    "student_no" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "date_of_birth" TEXT NOT NULL,
    "gender" TEXT,
    "blood_group" TEXT,
    "nationality" TEXT,
    "marital_status" TEXT,
    "mobile" TEXT,
    "email" TEXT,
    "present_address" TEXT,
    "permanent_address" TEXT,
    "father_name" TEXT,
    "mother_name" TEXT,
    "guardian_name" TEXT,
    "guardian_relation" TEXT,
    "guardian_mobile" TEXT,
    "emergency_name" TEXT,
    "emergency_mobile" TEXT,
    "education" TEXT,
    "aadhaar" TEXT,
    "pan_no" TEXT,
    "bank_name" TEXT,
    "bank_account_number" TEXT,
    "bank_ifsc_code" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "admission_date" TEXT,
    "consent_by" TEXT,
    "consent_method" TEXT,
    "consent_at" TIMESTAMP(3),
    "consent_recorded_by" TEXT,
    "login_enabled" BOOLEAN NOT NULL DEFAULT false,
    "pin_hash" TEXT,
    "pin_failed" INTEGER NOT NULL DEFAULT 0,
    "pin_must_change" BOOLEAN NOT NULL DEFAULT true,
    "locked_until" TIMESTAMP(3),
    "sessions_valid_from" TIMESTAMP(3),
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tr_students_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tr_courses" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL DEFAULT 'default-org',
    "name" TEXT NOT NULL,
    "description" TEXT,
    "duration_hours" DOUBLE PRECISION,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "tr_courses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tr_batches" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL DEFAULT 'default-org',
    "course_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "start_date" TEXT,
    "end_date" TEXT,
    "trainer" TEXT,
    "venue" TEXT,
    "timing" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PLANNED',

    CONSTRAINT "tr_batches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tr_enrolments" (
    "id" TEXT NOT NULL,
    "batch_id" TEXT NOT NULL,
    "student_id" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ENROLLED',
    "marks" DOUBLE PRECISION,
    "max_marks" DOUBLE PRECISION,
    "result" TEXT,
    "certificate_no" TEXT,
    "certificate_on" TIMESTAMP(3),
    "placed_at" TEXT,
    "placement_role" TEXT,
    "placed_on" TEXT,

    CONSTRAINT "tr_enrolments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tr_attendance" (
    "batch_id" TEXT NOT NULL,
    "student_id" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "marked_by" TEXT,

    CONSTRAINT "tr_attendance_pkey" PRIMARY KEY ("batch_id","student_id","date")
);

-- CreateIndex
CREATE UNIQUE INDEX "tr_students_student_no_key" ON "tr_students"("student_no");

-- CreateIndex
CREATE INDEX "tr_students_mobile_idx" ON "tr_students"("mobile");

-- CreateIndex
CREATE UNIQUE INDEX "tr_enrolments_certificate_no_key" ON "tr_enrolments"("certificate_no");

-- CreateIndex
CREATE INDEX "tr_enrolments_student_id_idx" ON "tr_enrolments"("student_id");

-- CreateIndex
CREATE UNIQUE INDEX "tr_enrolments_batch_id_student_id_key" ON "tr_enrolments"("batch_id", "student_id");

-- CreateIndex
CREATE INDEX "tr_attendance_student_id_idx" ON "tr_attendance"("student_id");

-- AddForeignKey
ALTER TABLE "tr_batches" ADD CONSTRAINT "tr_batches_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "tr_courses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tr_enrolments" ADD CONSTRAINT "tr_enrolments_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "tr_batches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tr_enrolments" ADD CONSTRAINT "tr_enrolments_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "tr_students"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tr_attendance" ADD CONSTRAINT "tr_attendance_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "tr_batches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tr_attendance" ADD CONSTRAINT "tr_attendance_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "tr_students"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE tr_students ENABLE ROW LEVEL SECURITY;
ALTER TABLE tr_courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE tr_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE tr_enrolments ENABLE ROW LEVEL SECURITY;
ALTER TABLE tr_attendance ENABLE ROW LEVEL SECURITY;
