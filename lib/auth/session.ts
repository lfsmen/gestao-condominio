import { DEV_SESSION_COOKIE, isDevAuth, supabaseConfig } from "@/lib/auth/mode";
import { prisma } from "@/lib/db";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { cookies } from "next/headers";

export interface Session {
  userId: string;
  email: string;
  nome: string;
}

/**
 * Devolve a sessão actual ou null.
 * - Produção: utilizador do Supabase Auth (magic link), ligado ao `User` da app
 *   pelo email. O `User` é criado na primeira entrada.
 * - Dev (`isDevAuth()`): cookie `ac_session` com o userId.
 */
export async function getSession(): Promise<Session | null> {
  // Ler cookies sempre: marca a página como dinâmica, mesmo sem auth configurada.
  const cookieStore = await cookies();
  if (isDevAuth()) return getDevSession(cookieStore);
  if (!supabaseConfig()) return null;

  const supabase = await createSupabaseServerClient();
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();
  const email = authUser?.email?.toLowerCase();
  if (!email) return null;

  const user = await prisma.user.upsert({
    where: { email },
    update: {},
    create: { email, nome: email.split("@")[0] },
  });
  return { userId: user.id, email: user.email, nome: user.nome };
}

async function getDevSession(
  cookieStore: Awaited<ReturnType<typeof cookies>>,
): Promise<Session | null> {
  const sessionCookie = cookieStore.get(DEV_SESSION_COOKIE);
  if (!sessionCookie) return null;

  const user = await prisma.user.findUnique({
    where: { id: sessionCookie.value },
  });
  if (!user) return null;

  return { userId: user.id, email: user.email, nome: user.nome };
}

export async function requireSession(): Promise<Session> {
  const session = await getSession();
  if (!session) {
    throw new Error("Sessão necessária");
  }
  return session;
}

/** Só para o sign-in de desenvolvimento. Recusa fora de `isDevAuth()`. */
export async function setDevSession(userId: string) {
  if (!isDevAuth()) {
    throw new Error("Sign-in de desenvolvimento desactivado");
  }
  const cookieStore = await cookies();
  cookieStore.set(DEV_SESSION_COOKIE, userId, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}

export async function clearSession() {
  const cookieStore = await cookies();
  cookieStore.delete(DEV_SESSION_COOKIE);
  if (!isDevAuth() && supabaseConfig()) {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut();
  }
}
