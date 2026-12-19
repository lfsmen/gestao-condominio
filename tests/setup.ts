import { afterAll } from "vitest";
import { setupTestDatabase } from "./helpers/db";

// Corre antes de cada ficheiro de teste (e antes dos seus imports), para que o
// singleton de Prisma em `@/lib/db` já nasça apontado para o schema isolado.
const { schema } = setupTestDatabase();

afterAll(async () => {
  const { prisma } = await import("@/lib/db");
  await prisma.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
  await prisma.$disconnect();
});
