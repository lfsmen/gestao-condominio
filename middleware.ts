import { DEV_SESSION_COOKIE, isDevAuth, supabaseConfig } from "@/lib/auth/mode";
import { createServerClient } from "@supabase/ssr";
import { type NextRequest, NextResponse } from "next/server";

const PUBLIC_PATHS = ["/sign-in", "/auth/", "/accept-invite", "/api/sign-out", "/api/cron"];

function redirectToSignIn(req: NextRequest) {
  const url = req.nextUrl.clone();
  url.pathname = "/sign-in";
  url.search = "";
  url.searchParams.set("next", req.nextUrl.pathname + req.nextUrl.search);
  return NextResponse.redirect(url);
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (pathname.startsWith("/_next") || pathname.startsWith("/favicon")) {
    return NextResponse.next();
  }
  const isPublic = pathname === "/" || PUBLIC_PATHS.some((p) => pathname.startsWith(p));

  if (isDevAuth()) {
    if (!isPublic && !req.cookies.get(DEV_SESSION_COOKIE)) return redirectToSignIn(req);
    return NextResponse.next();
  }

  const config = supabaseConfig();
  if (!config) {
    // Auth não configurada: só as páginas públicas funcionam (o /sign-in explica).
    return isPublic ? NextResponse.next() : redirectToSignIn(req);
  }

  // Padrão @supabase/ssr: refrescar o token e propagar os cookies na resposta.
  let res = NextResponse.next({ request: req });
  const supabase = createServerClient(config.url, config.anonKey, {
    cookies: {
      getAll() {
        return req.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        for (const { name, value } of cookiesToSet) req.cookies.set(name, value);
        res = NextResponse.next({ request: req });
        for (const { name, value, options } of cookiesToSet) {
          res.cookies.set(name, value, options);
        }
        for (const [key, value] of Object.entries(headers)) res.headers.set(key, value);
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user && !isPublic) return redirectToSignIn(req);
  return res;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
