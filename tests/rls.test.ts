import type { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// Verifica a migration `rls_bloquear_data_api`: nenhuma tabela pode ser lida
// ou escrita pelos roles da Data API do Supabase (anon / authenticated).
// Localmente esses roles não existem, por isso o teste cria-os.

let prisma: PrismaClient;
let schema: string;

const ROLES = ["anon", "authenticated"] as const;

beforeAll(async () => {
  prisma = (await import("@/lib/db")).prisma;
  const [{ current_schema }] = await prisma.$queryRaw<{ current_schema: string }[]>`
    SELECT current_schema()`;
  schema = current_schema;

  for (const role of ROLES) {
    await prisma.$executeRawUnsafe(
      `DO $$ BEGIN CREATE ROLE ${role} NOLOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END $$`,
    );
    // Simula os grants por omissão do Supabase: mesmo com privilégios na
    // tabela, o RLS sem políticas tem de devolver zero linhas.
    await prisma.$executeRawUnsafe(`GRANT USAGE ON SCHEMA "${schema}" TO ${role}`);
    await prisma.$executeRawUnsafe(`GRANT ALL ON ALL TABLES IN SCHEMA "${schema}" TO ${role}`);
  }

  await prisma.condominio.create({
    data: { id: "cond-a", nome: "Condomínio A", morada: "Rua A" },
  });
});

afterAll(async () => {
  for (const role of ROLES) {
    await prisma.$executeRawUnsafe(`REVOKE ALL ON ALL TABLES IN SCHEMA "${schema}" FROM ${role}`);
    await prisma.$executeRawUnsafe(`REVOKE USAGE ON SCHEMA "${schema}" FROM ${role}`);
  }
});

class Rollback {
  constructor(readonly result: unknown) {}
}

/** Corre `sql` como `role` numa transacção que é sempre revertida. */
async function asRole<T>(role: string, sql: string): Promise<T> {
  try {
    await prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(`SET LOCAL ROLE ${role}`);
      throw new Rollback(await tx.$queryRawUnsafe(sql));
    });
  } catch (e) {
    if (e instanceof Rollback) return e.result as T;
    throw e;
  }
  throw new Error("inalcançável");
}

describe("RLS — Data API do Supabase bloqueada", () => {
  it("todas as tabelas do schema têm RLS ligado", async () => {
    const semRls = await prisma.$queryRaw<{ relname: string }[]>`
      SELECT c.relname
      FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = current_schema() AND c.relkind = 'r' AND NOT c.relrowsecurity`;
    expect(semRls).toEqual([]);
  });

  it("nenhuma tabela tem políticas (deny-all)", async () => {
    const politicas = await prisma.$queryRaw<{ policyname: string }[]>`
      SELECT policyname FROM pg_policies WHERE schemaname = current_schema()`;
    expect(politicas).toEqual([]);
  });

  for (const role of ROLES) {
    it(`${role} não lê nenhuma linha`, async () => {
      const rows = await asRole<unknown[]>(role, `SELECT * FROM "Condominio"`);
      expect(rows).toEqual([]);
    });

    it(`${role} não consegue inserir`, async () => {
      await expect(
        asRole(
          role,
          `INSERT INTO "Condominio" (id, nome, morada, "updatedAt")
           VALUES ('cond-x', 'X', 'Rua X', now()) RETURNING id`,
        ),
      ).rejects.toThrow(/row-level security/);
    });
  }

  it("a app (dono das tabelas, via Prisma) continua a ler normalmente", async () => {
    const conds = await prisma.condominio.findMany();
    expect(conds.map((c) => c.id)).toEqual(["cond-a"]);
  });
});
