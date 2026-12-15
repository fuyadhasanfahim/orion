-- CreateTable
CREATE TABLE "role_permission" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "role" "TenantRole" NOT NULL,
    "permission" TEXT NOT NULL,
    "granted" BOOLEAN NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "role_permission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "member_permission" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "membershipId" TEXT NOT NULL,
    "permission" TEXT NOT NULL,
    "granted" BOOLEAN NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "member_permission_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "role_permission_organizationId_role_permission_key" ON "role_permission"("organizationId", "role", "permission");

-- CreateIndex
CREATE INDEX "member_permission_organizationId_idx" ON "member_permission"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "member_permission_membershipId_permission_key" ON "member_permission"("membershipId", "permission");

-- AddForeignKey
ALTER TABLE "role_permission" ADD CONSTRAINT "role_permission_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "member_permission" ADD CONSTRAINT "member_permission_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "member_permission" ADD CONSTRAINT "member_permission_membershipId_fkey" FOREIGN KEY ("membershipId") REFERENCES "organization_membership"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- OWNER always has every permission (lib/permissions.ts); a stored override
-- for it would be silently ignored, so refuse it outright.
ALTER TABLE "role_permission" ADD CONSTRAINT "role_permission_not_owner" CHECK ("role" <> 'OWNER');
