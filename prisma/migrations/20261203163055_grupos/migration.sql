-- Grupos do vôlei, admins por vôlei, histórico de removidos e prazo para entrar.
-- O bloqueio por evento deixa de existir (EventBlock é removida).

-- CreateEnum
CREATE TYPE "GroupRole" AS ENUM ('ADMIN', 'MEMBER');

-- DropForeignKey
ALTER TABLE "EventBlock" DROP CONSTRAINT "EventBlock_sessionId_fkey";

-- DropForeignKey
ALTER TABLE "EventBlock" DROP CONSTRAINT "EventBlock_userId_fkey";

-- AlterTable (colunas nascem nulas para preencher os vôleis que já existem)
ALTER TABLE "GameSession" ADD COLUMN     "cashUsedCents" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "groupId" TEXT,
ADD COLUMN     "signupDeadline" TIMESTAMP(3);

-- DropTable
DROP TABLE "EventBlock";

-- CreateTable
CREATE TABLE "Group" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Group_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GroupMember" (
    "id" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" "GroupRole" NOT NULL DEFAULT 'MEMBER',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GroupMember_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EventManager" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EventManager_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SignupRemoval" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "removedById" TEXT,
    "paymentStatus" "PaymentStatus" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SignupRemoval_pkey" PRIMARY KEY ("id")
);

-- Vôleis que já existem: o prazo é o próprio horário do jogo, e todos vão para um
-- "Grupo do vôlei" inicial, do superadmin mais antigo (ou da pessoa mais antiga),
-- com todo mundo que já criou ou participou de algum vôlei como membro.
UPDATE "GameSession" SET "signupDeadline" = "startsAt";

INSERT INTO "Group" ("id", "name", "createdById")
SELECT 'grupo-inicial', 'Grupo do vôlei', (
  SELECT "id" FROM "User" ORDER BY ("role" = 'SUPERADMIN') DESC, "createdAt" ASC LIMIT 1
)
WHERE EXISTS (SELECT 1 FROM "GameSession");

INSERT INTO "GroupMember" ("id", "groupId", "userId", "role")
SELECT 'gm-' || u."id", 'grupo-inicial', u."id",
  CASE WHEN u."id" = g."createdById" THEN 'ADMIN'::"GroupRole" ELSE 'MEMBER'::"GroupRole" END
FROM "User" u
JOIN "Group" g ON g."id" = 'grupo-inicial'
WHERE u."id" = g."createdById"
   OR EXISTS (SELECT 1 FROM "GameSession" s WHERE s."createdById" = u."id")
   OR EXISTS (SELECT 1 FROM "Signup" su WHERE su."userId" = u."id");

UPDATE "GameSession" SET "groupId" = 'grupo-inicial';

ALTER TABLE "GameSession" ALTER COLUMN "groupId" SET NOT NULL;
ALTER TABLE "GameSession" ALTER COLUMN "signupDeadline" SET NOT NULL;

-- Quem criou cada vôlei também fica na lista dele (a partir de agora o criador entra automaticamente).
-- Não mexe nos antigos: só vale para os novos.

-- CreateIndex
CREATE INDEX "GroupMember_userId_idx" ON "GroupMember"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "GroupMember_groupId_userId_key" ON "GroupMember"("groupId", "userId");

-- CreateIndex
CREATE INDEX "EventManager_userId_idx" ON "EventManager"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "EventManager_sessionId_userId_key" ON "EventManager"("sessionId", "userId");

-- CreateIndex
CREATE INDEX "SignupRemoval_sessionId_idx" ON "SignupRemoval"("sessionId");

-- CreateIndex
CREATE INDEX "GameSession_groupId_idx" ON "GameSession"("groupId");

-- AddForeignKey
ALTER TABLE "Group" ADD CONSTRAINT "Group_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GroupMember" ADD CONSTRAINT "GroupMember_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GroupMember" ADD CONSTRAINT "GroupMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GameSession" ADD CONSTRAINT "GameSession_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventManager" ADD CONSTRAINT "EventManager_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "GameSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventManager" ADD CONSTRAINT "EventManager_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SignupRemoval" ADD CONSTRAINT "SignupRemoval_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "GameSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SignupRemoval" ADD CONSTRAINT "SignupRemoval_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SignupRemoval" ADD CONSTRAINT "SignupRemoval_removedById_fkey" FOREIGN KEY ("removedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
