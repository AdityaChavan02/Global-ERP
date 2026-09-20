-- CreateTable
CREATE TABLE "RefreshToken" (
    "id" SERIAL NOT NULL,
    "token" TEXT NOT NULL,
    "user_id" INTEGER NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RefreshToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Employee" (
    "EMPNO" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nationality" TEXT,
    "reportingManager" TEXT,
    "department" TEXT,
    "dateOfBirth" TEXT,
    "grade" TEXT,
    "maritalStatus" TEXT,
    "designation" TEXT,
    "panNo" TEXT,
    "bloodGroup" TEXT,
    "aadhaar" TEXT,
    "weddingAnniversary" TEXT,
    "presentAddress" TEXT,
    "presentTelephone" TEXT,
    "presentMobile" TEXT,
    "presentEmail" TEXT,
    "permanentAddress" TEXT,
    "permanentTelephone" TEXT,
    "permanentMobile" TEXT,
    "permanentEmail" TEXT,
    "emergencyContactPerson" TEXT,
    "emergencyMobile" TEXT,
    "emergencyAddress" TEXT,
    "family" JSONB,
    "education" JSONB,
    "training" JSONB,
    "employment" JSONB,
    "languages" JSONB,
    "references" JSONB,
    "computerProficiency" TEXT,
    "specialTraining" TEXT,
    "thesisProject" TEXT,
    "otherInfo" TEXT,
    "passportNo" TEXT,
    "passportIssueDate" TEXT,
    "passportExpiry" TEXT,
    "passportIssuedAt" TEXT,
    "licenseNo" TEXT,
    "licenseIssueDate" TEXT,
    "licenseExpiry" TEXT,
    "licenseIssuedAt" TEXT,
    "hobbies" TEXT,
    "crimeConvicted" TEXT,
    "crimeDetails" TEXT,
    "majorIllness" TEXT,
    "illnessDetails" TEXT,
    "appliedBefore" TEXT,
    "appliedForPosition" TEXT,
    "place" TEXT,
    "date" TEXT,
    "photoDataUrl" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Employee_pkey" PRIMARY KEY ("EMPNO")
);

-- CreateTable
CREATE TABLE "OnboardingSubmission" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "department" TEXT,
    "formData" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'Pending',
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OnboardingSubmission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ESISubmission" (
    "id" TEXT NOT NULL,
    "candidateId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "formData" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'Pending',
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ESISubmission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EPFSubmission" (
    "id" TEXT NOT NULL,
    "candidateId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "formData" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'Pending',
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EPFSubmission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NominationSubmission" (
    "id" TEXT NOT NULL,
    "candidateId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "formData" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'Pending',
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NominationSubmission_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "RefreshToken_token_key" ON "RefreshToken"("token");

-- AddForeignKey
ALTER TABLE "RefreshToken" ADD CONSTRAINT "RefreshToken_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
