import { safeNext } from "@/lib/auth/mode";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { type NextRequest, NextResponse } from "next/server";

/**
 * Destino do magic link.
 * - `token_hash` (template de email recomendado, ver README): funciona mesmo que
 *   o link seja aberto noutro dispositivo.
 * - `code` (template por omissão do Supabase, PKCE): só funciona no mesmo browser
 *   onde o link foi pedido.
 */
export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const tokenHash = params.get("token_hash");
  const code = params.get("code");
  const next = safeNext(params.get("next"));

  const supabase = await createSupabaseServerClient();
  let ok = false;
  if (tokenHash) {
    const { error } = await supabase.auth.verifyOtp({ type: "email", token_hash: tokenHash });
    ok = !error;
  } else if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    ok = !error;
  }

  const destino = ok ? next : "/sign-in?erro=link";
  return NextResponse.redirect(new URL(destino, req.nextUrl.origin));
}
