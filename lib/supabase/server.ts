import { supabaseConfig } from "@/lib/auth/mode";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

/**
 * Cliente Supabase para Server Components, Server Actions e Route Handlers.
 * Só é usado para Auth — os dados vão sempre pelo Prisma.
 * Criar um por pedido (não reutilizar).
 */
export async function createSupabaseServerClient() {
  const config = supabaseConfig();
  if (!config) {
    throw new Error(
      "Supabase Auth não configurado: definir NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY",
    );
  }
  const cookieStore = await cookies();

  return createServerClient(config.url, config.anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Chamado a partir de um Server Component, onde não se podem escrever
          // cookies. O middleware refresca a sessão em cada pedido.
        }
      },
    },
  });
}
