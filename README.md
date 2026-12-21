# Administração de Condomínio

Aplicação web para administração de condomínios em Portugal — quotas mensais,
grandes despesas com derrama, reuniões, ocorrências.

Implementa SPEC v2.1 (ver `SPEC.md`).

## Stack

- **Framework:** Next.js 15 (App Router) + React 19 + TypeScript
- **DB:** Postgres — Supabase em produção, Postgres local em dev/testes
- **ORM:** Prisma 5
- **UI:** Tailwind + shadcn-style components
- **Validação:** Zod
- **Tests:** Vitest (unit + integration contra Postgres real)
- **Lint/Format:** Biome

## Setup

```bash
pnpm install
cp .env.example .env.local
# Editar .env.local — DATABASE_URL/DIRECT_URL para um Postgres local + DEV_AUTH_USER

createdb gc_dev                  # e, para os testes: createdb gc_test
pnpm prisma generate
pnpm prisma migrate dev          # aplica as migrations ao Postgres local
pnpm db:seed                     # opcional: cria condomínio de exemplo

pnpm dev                         # http://localhost:3000
```

Com `DEV_AUTH_USER=1` o sign-in é simplificado (basta indicar email + nome — não envia magic link).
Este modo **só funciona fora de produção** (`NODE_ENV !== "production"`); em `next start` e na Vercel
o login é sempre por magic link do Supabase Auth.

## Comandos

```bash
pnpm dev                         # dev server
pnpm test                        # unit + integration
pnpm lint                        # biome check
pnpm lint:fix                    # biome auto-fix
pnpm build && pnpm start         # produção local

# Cron mensal (chamada manual em dev):
curl -X POST http://localhost:3000/api/cron/gerar-quotas-mensais \
  -H "Authorization: Bearer $CRON_SECRET" \
  -H "Content-Type: application/json" \
  -d '{"mes": 4, "ano": 2026}'
```

## Fluxo principal (admin)

1. **Criar condomínio** — `/criar-condominio` (primeiro user vira admin).
2. **Adicionar frações** — `/[id]/admin/membros` (identificador + permilagem).
3. **Convidar moradores** — mesmo ecrã. Email com token enviado (Resend em produção, log local em dev).
4. **Configurar quota base** — `/[id]/admin/quota-base` (modos: valor único / permilagem / manual).
5. **Cron mensal** — gera 1 quota por fração no dia 1 (sem proporcionalidade — v2.1).
6. **Grande despesa**:
   - `/[id]/admin/grandes-despesas/nova` → preview reactivo do impacto por fração.
   - Associar a uma reunião agendada → cria `Decisao(GRANDE_DESPESA)`.
   - Em "Publicar acta" da reunião, marcar a decisão como APROVADO → cria N×M `ImputacaoExtra`.
   - Próximo cron mensal aplica os extras à quota.
7. **Anular grande despesa**:
   - 2-step com motivo obrigatório.
   - Imputações futuras (PENDENTES) → ANULADA, removidas das próximas quotas.
   - Imputações já aplicadas → marcadas para reembolso em
     `/[id]/admin/grandes-despesas/[id]/reembolsos`.
   - Admin trata reembolso fora da app, marca como tratado.
   - Reverter anulação é bloqueado se algum reembolso já foi marcado tratado.

## Vista do morador

`/[id]/orcamento/minhas-contas` — UI adaptativa em função de extras:

- 0 extras: só base.
- 1 extra: linha nomeada laranja, clicável.
- ≥ 2 extras: linha consolidada laranja, abre `<DerramaBreakdownModal/>` com breakdown.

## Estrutura

```
app/
  (public)         → /sign-in, /accept-invite/[token], /criar-condominio
  [condominioId]/
    layout.tsx     → tenant guard + nav
    dashboard/
    orcamento/{minhas-contas, contas-gerais}
    reunioes/{[id]}
    ocorrencias/
    admin/{quota-base, despesas-correntes, grandes-despesas/{[id], [id]/reembolsos, nova}, membros, audit}
  api/
    cron/gerar-quotas-mensais
    quotas/[id]/pagar
    condominios/[id]/grandes-despesas/[id]/reembolsos
    sign-out
components/
  ui/              → shadcn-style primitives
  domain/          → QuotaCard, DerramaBreakdownModal, ReembolsoTracker, DerramaPreview
lib/
  constants.ts     → constantes tipadas para estados/modos (colunas String)
  db/              → Prisma singleton
  auth/            → session (Supabase Auth / dev), mode (isDevAuth, safeNext), invite (token sha256)
  supabase/        → cliente Supabase server-side (só Auth; dados vão pelo Prisma)
  tenancy/         → getMembership, isAdmin
  quotas/          → geracao (cron), minhas-contas
  grandes-despesas/→ calculo, workflow (criar/aprovar/anular/reembolso), reembolsos
  audit/           → recordAudit, listAudit
  notifications/   → email (Resend em produção, log local em dev)
  utils.ts         → cn, formatEuros, formatData, formatMesAno
prisma/
  schema.prisma
  seed.ts
tests/
  calculo.test.ts  → cálculo de imputação (rateio igual / permilagem) + prestações
  workflow.test.ts → cron, aprovação, anulação, reembolsos, UI adaptativa (AC-9..25)
  rls.test.ts      → RLS: Data API do Supabase (anon/authenticated) bloqueada
  setup.ts         → cada ficheiro de teste corre num schema Postgres isolado
```

## Notas de implementação

- **Money em cents (Int).** Sem floats em valores monetários.
- **Multi-tenant via `condominioId` em todas as queries.** Helper `getMembership(userId, condominioId)`
  bloqueia cross-tenant.
- **RLS deny-all.** A app só acede à BD via Prisma (role dono das tabelas, não afectado por RLS).
  A migration `rls_bloquear_data_api` liga RLS sem políticas em todas as tabelas e revoga
  privilégios a `anon`/`authenticated`: a Data API do Supabase não devolve nada. Tabelas novas
  têm de ter RLS ligado — `tests/rls.test.ts` falha se alguma não tiver.
- **Estados como strings.** Colunas `String` com constantes tipadas em `lib/constants.ts`.
- **Sem proporcionalidade na entrada/saída a meio do mês (v2.1).** Quota é sempre o valor mensal
  cheio. Acerto entre comprador/vendedor é fora da app.
- **Reembolsos pós-anulação são tracking apenas (v2.1).** A app não processa pagamentos.

## Deploy

1. Criar projecto Supabase, copiar URLs/keys para `.env`.
   `DATABASE_URL` = pooler (porta 6543, `?pgbouncer=true`); `DIRECT_URL` = ligação directa (5432).
2. `pnpm prisma migrate deploy` (cria as tabelas e liga o RLS).
3. Configurar `vercel.json` (já incluído — cron dia 1 às 05:00 UTC).
4. Deploy a Vercel.

### Supabase Auth (magic link)

No dashboard do Supabase:

1. **Authentication → URL Configuration**: *Site URL* = `NEXT_PUBLIC_APP_URL`; em *Redirect URLs*
   adicionar `https://<domínio>/**` (e `http://localhost:3000/**` para testar localmente).
2. **Authentication → Email Templates**: nos templates **Magic Link** e **Confirm signup**, trocar o
   link por:

   ```html
   <a href="{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=email">Entrar</a>
   ```

   Assim o link funciona mesmo que seja aberto noutro dispositivo. Com o template por omissão
   também funciona, mas só no mesmo browser onde o link foi pedido.
3. (Recomendado) **Authentication → SMTP Settings**: usar o Resend como SMTP, para os emails de login
   saírem do mesmo domínio e sem o limite de envio do SMTP de teste do Supabase.

O `User` da app é ligado ao utilizador do Supabase pelo email e criado na primeira entrada.
Para aceitar um convite é preciso entrar com o email para onde o convite foi enviado.

## Tests

`pnpm test` corre 41 testes contra Postgres (`TEST_DATABASE_URL`, default
`postgresql://postgres:postgres@localhost:5432/gc_test`):

- Cálculo de rateio (igual / permilagem) — sem perda de cêntimos.
- Geração mensal de quotas — idempotência, sem proporcionalidade.
- Aprovação de grande despesa — N×M imputações.
- Anulação — separação correcta entre PENDENTES / APLICADAS, criação de reembolsos.
- Marcar reembolso como tratado + bloqueio de reverter se há tratados.
- UI adaptativa de minhas contas — 0/1/≥2 extras.
- RLS — todas as tabelas com RLS, `anon`/`authenticated` sem leitura nem escrita.
- Auth — redirect pós-login só para caminhos internos; sign-in de dev nunca activo em produção.

Cobre AC-9, AC-10, AC-11, AC-12, AC-13, AC-14, AC-15, AC-18..21, AC-22..25.
