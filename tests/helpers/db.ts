import { execSync } from "node:child_process";
import { randomBytes } from "node:crypto";

/**
 * Prepara uma BD de teste isolada: um schema Postgres novo por ficheiro de
 * teste, com as migrations reais aplicadas (incluindo RLS).
 *
 * Usa TEST_DATABASE_URL (default: Postgres local). Tem de ser chamado antes
 * de importar `@/lib/db`, porque o Prisma lê DATABASE_URL ao instanciar.
 */
export function setupTestDatabase(): { url: string; schema: string } {
  const base =
    process.env.TEST_DATABASE_URL ?? "postgresql://postgres:postgres@localhost:5432/gc_test";
  const schema = `test_${randomBytes(6).toString("hex")}`;
  const url = `${base}${base.includes("?") ? "&" : "?"}schema=${schema}`;

  process.env.DATABASE_URL = url;
  process.env.DIRECT_URL = url;

  execSync("pnpm prisma migrate deploy", {
    env: { ...process.env, DATABASE_URL: url, DIRECT_URL: url },
    stdio: "ignore",
  });

  return { url, schema };
}
