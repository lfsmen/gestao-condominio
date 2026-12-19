// Helpers de autenticação sem dependências de Node/Prisma (usáveis no middleware).

/** Cookie do sign-in de desenvolvimento (guarda o userId). */
export const DEV_SESSION_COOKIE = "ac_session";

/**
 * Sign-in de desenvolvimento (email + nome, sem magic link).
 * Só activo com DEV_AUTH_USER definido E fora de produção — nunca em `next start`
 * nem na Vercel, mesmo que a variável lá esteja por engano.
 */
export function isDevAuth(): boolean {
  return Boolean(process.env.DEV_AUTH_USER) && process.env.NODE_ENV !== "production";
}

/** URL + anon key do Supabase, ou null se não estiverem configurados. */
export function supabaseConfig(): { url: string; anonKey: string } | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;
  return { url, anonKey };
}

/**
 * Destino de redirect após login. Só caminhos internos ("/x"); qualquer outra
 * coisa ("//evil.com", "https://…", "/\\evil.com") volta a "/" (open redirect).
 */
export function safeNext(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) {
    return "/";
  }
  return next;
}
