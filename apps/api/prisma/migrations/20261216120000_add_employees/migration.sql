CREATE TYPE "EmploymentStatus" AS ENUM ('ACTIVE', 'ON_LEAVE', 'INACTIVE');

CREATE TABLE "employee" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "membershipId" TEXT,
    "name" TEXT NOT NULL,
    "email" TEXT,
    "department" TEXT,
    "designation" TEXT,
    "employmentStatus" "EmploymentStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "employee_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "employee_membershipId_key" ON "employee"("membershipId");
CREATE UNIQUE INDEX "employee_organizationId_email_key" ON "employee"("organizationId", "email");
CREATE INDEX "employee_organizationId_name_idx" ON "employee"("organizationId", "name");

ALTER TABLE "employee" ADD CONSTRAINT "employee_organizationId_fkey"
    FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "employee" ADD CONSTRAINT "employee_membershipId_fkey"
    FOREIGN KEY ("membershipId") REFERENCES "organization_membership"("id") ON DELETE SET NULL ON UPDATE CASCADE;

INSERT INTO "employee" ("id", "organizationId", "membershipId", "name", "email", "createdAt", "updatedAt")
SELECT m."id", m."organizationId", m."id", u."name", u."email", m."createdAt", CURRENT_TIMESTAMP
FROM "organization_membership" m
JOIN "user" u ON u."id" = m."userId";
