-- RLS: bloquear todo o acesso via Data API do Supabase (PostgREST).
--
-- A app só acede à BD pelo Prisma, ligado como o dono das tabelas (role
-- `postgres`), que não é afectado por RLS. O isolamento entre condomínios é
-- feito no código (lib/tenancy). Os roles `anon` e `authenticated` (anon key /
-- JWT de utilizador) não precisam de ler nada directamente, por isso:
--   1. RLS ligado em todas as tabelas do schema, sem políticas => deny-all.
--   2. Privilégios revogados a anon/authenticated (defesa em profundidade).
--
-- Se um dia a app ler dados via supabase-js, adicionar políticas por
-- condominioId numa nova migration (ver WORKING.md, decision log).

DO $$
DECLARE
  t record;
BEGIN
  FOR t IN
    SELECT tablename FROM pg_tables WHERE schemaname = current_schema()
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t.tablename);
  END LOOP;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA %I FROM anon', current_schema());
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA %I FROM authenticated', current_schema());
  END IF;
END
$$;
