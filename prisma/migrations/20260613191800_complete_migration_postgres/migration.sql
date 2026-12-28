-- CreateEnum
CREATE TYPE "Role" AS ENUM ('USER', 'LEGACY', 'INVITED', 'ADMIN');

-- CreateEnum
CREATE TYPE "WorkType" AS ENUM ('REMOTE', 'HYBRID', 'ONSITE');

-- CreateEnum
CREATE TYPE "ReferralType" AS ENUM ('DIRECT_VOUCHER', 'PORTAL_SUBMISSION', 'INFORMATION_LEAD');

-- CreateEnum
CREATE TYPE "Status" AS ENUM ('APPLIED', 'RESUME_SHORTLISTED', 'SELECTED', 'REJECTED', 'CLICKED_APPLY', 'JOB_ACHIEVED', 'NOT_SELECTED');

-- CreateEnum
CREATE TYPE "ExternalApplyResponse" AS ENUM ('GOT_INTERVIEW', 'REJECTED', 'NO_RESPONSE', 'JOB_ACHIEVED', 'NOT_SELECTED');

-- CreateEnum
CREATE TYPE "InviteRequestStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "fullName" VARCHAR(255) NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "passwordHash" TEXT,
    "avatarUrl" TEXT,
    "phoneNumber" VARCHAR(20),
    "designation" VARCHAR(255),
    "currentCompany" VARCHAR(255),
    "location" VARCHAR(255),
    "linkedinUrl" VARCHAR(500),
    "skills" JSONB,
    "resumeFileUrl" TEXT,
    "resumeParsed" BOOLEAN NOT NULL DEFAULT false,
    "yearsOfExperience" INTEGER,
    "isLegacyMember" BOOLEAN NOT NULL DEFAULT false,
    "isEliteMember" BOOLEAN NOT NULL DEFAULT false,
    "membershipExpiry" TIMESTAMP(3),
    "firstLoginAt" TIMESTAMP(3),
    "invitationCode" VARCHAR(20),
    "invitedByCode" VARCHAR(20),
    "isVerified" BOOLEAN NOT NULL DEFAULT false,
    "isBlocked" BOOLEAN NOT NULL DEFAULT false,
    "role" "Role" NOT NULL DEFAULT 'INVITED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "jobs" (
    "id" TEXT NOT NULL,
    "title" VARCHAR(255) NOT NULL,
    "companyName" VARCHAR(255) NOT NULL,
    "companyLogoUrl" TEXT,
    "location" VARCHAR(255),
    "workType" "WorkType" NOT NULL DEFAULT 'REMOTE',
    "referralType" "ReferralType" NOT NULL DEFAULT 'DIRECT_VOUCHER',
    "externalJobUrl" TEXT,
    "applyClickCount" INTEGER NOT NULL DEFAULT 0,
    "salaryRange" VARCHAR(255),
    "experienceRange" VARCHAR(255),
    "jobDescription" TEXT,
    "tags" JSONB,
    "skillsRequired" JSONB,
    "minExperience" INTEGER,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "postedById" TEXT NOT NULL,

    CONSTRAINT "jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "applications" (
    "id" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "applicantId" TEXT NOT NULL,
    "referrerId" TEXT NOT NULL,
    "status" "Status" NOT NULL DEFAULT 'APPLIED',
    "resumeFileUrl" TEXT,
    "externalApplyResponse" "ExternalApplyResponse",
    "aiMatchPercentage" INTEGER,
    "aiMissingSkills" JSONB,
    "aiStrongSkills" JSONB,
    "aiInsightSummary" TEXT,
    "experienceGap" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "applications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invitations" (
    "id" TEXT NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "code" VARCHAR(20) NOT NULL,
    "isUsed" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "invitations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "otp_cache" (
    "id" TEXT NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "otp" VARCHAR(6) NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "otp_cache_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "feedbacks" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "subject" VARCHAR(255) NOT NULL,
    "message" VARCHAR(2000) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "feedbacks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invite_requests" (
    "id" TEXT NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "fullName" VARCHAR(255) NOT NULL,
    "message" TEXT,
    "status" "InviteRequestStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "invite_requests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "users_phoneNumber_key" ON "users"("phoneNumber");

-- CreateIndex
CREATE UNIQUE INDEX "users_linkedinUrl_key" ON "users"("linkedinUrl");

-- CreateIndex
CREATE UNIQUE INDEX "users_invitationCode_key" ON "users"("invitationCode");

-- CreateIndex
CREATE INDEX "users_email_idx" ON "users"("email");

-- CreateIndex
CREATE INDEX "users_invitationCode_idx" ON "users"("invitationCode");

-- CreateIndex
CREATE INDEX "jobs_isActive_idx" ON "jobs"("isActive");

-- CreateIndex
CREATE INDEX "jobs_postedById_idx" ON "jobs"("postedById");

-- CreateIndex
CREATE INDEX "applications_applicantId_idx" ON "applications"("applicantId");

-- CreateIndex
CREATE INDEX "applications_referrerId_idx" ON "applications"("referrerId");

-- CreateIndex
CREATE INDEX "applications_jobId_idx" ON "applications"("jobId");

-- CreateIndex
CREATE INDEX "applications_status_idx" ON "applications"("status");

-- CreateIndex
CREATE UNIQUE INDEX "invitations_code_key" ON "invitations"("code");

-- CreateIndex
CREATE INDEX "invitations_email_idx" ON "invitations"("email");

-- CreateIndex
CREATE INDEX "invitations_code_idx" ON "invitations"("code");

-- CreateIndex
CREATE UNIQUE INDEX "otp_cache_email_key" ON "otp_cache"("email");

-- CreateIndex
CREATE INDEX "feedbacks_userId_idx" ON "feedbacks"("userId");

-- CreateIndex
CREATE INDEX "invite_requests_email_idx" ON "invite_requests"("email");

-- AddForeignKey
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_postedById_fkey" FOREIGN KEY ("postedById") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "applications" ADD CONSTRAINT "applications_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "applications" ADD CONSTRAINT "applications_applicantId_fkey" FOREIGN KEY ("applicantId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feedbacks" ADD CONSTRAINT "feedbacks_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
