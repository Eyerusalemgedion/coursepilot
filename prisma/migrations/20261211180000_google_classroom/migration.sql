-- AlterEnum
ALTER TYPE "SourceKind" ADD VALUE 'GOOGLE_CLASSROOM';

-- CreateTable
CREATE TABLE "google_connection" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "googleEmail" TEXT NOT NULL,
    "refreshTokenEncrypted" TEXT NOT NULL,
    "scopes" TEXT NOT NULL,
    "lastSyncAt" TIMESTAMP(3),
    "lastSuccessAt" TIMESTAMP(3),
    "lastError" TEXT,
    "lastAddedCount" INTEGER,
    "connectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "google_connection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "google_oauth_state" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "stateHash" TEXT NOT NULL,
    "codeVerifierEncrypted" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "google_oauth_state_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "classroom_course" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "connectionId" TEXT NOT NULL,
    "googleCourseId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "section" TEXT,
    "included" BOOLEAN NOT NULL DEFAULT true,
    "courseId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "classroom_course_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "google_connection_userId_key" ON "google_connection"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "google_oauth_state_stateHash_key" ON "google_oauth_state"("stateHash");

-- CreateIndex
CREATE INDEX "google_oauth_state_userId_idx" ON "google_oauth_state"("userId");

-- CreateIndex
CREATE INDEX "classroom_course_courseId_idx" ON "classroom_course"("courseId");

-- CreateIndex
CREATE UNIQUE INDEX "classroom_course_userId_googleCourseId_key" ON "classroom_course"("userId", "googleCourseId");

-- AddForeignKey
ALTER TABLE "google_connection" ADD CONSTRAINT "google_connection_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "google_oauth_state" ADD CONSTRAINT "google_oauth_state_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "classroom_course" ADD CONSTRAINT "classroom_course_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "classroom_course" ADD CONSTRAINT "classroom_course_connectionId_fkey" FOREIGN KEY ("connectionId") REFERENCES "google_connection"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "classroom_course" ADD CONSTRAINT "classroom_course_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "course"("id") ON DELETE SET NULL ON UPDATE CASCADE;

