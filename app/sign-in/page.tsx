import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { isDevAuth, safeNext, supabaseConfig } from "@/lib/auth/mode";
import { getSession, setDevSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

const MENSAGENS_ERRO: Record<string, string> = {
  link: "O link expirou ou já foi usado. Peça um novo.",
  envio: "Não foi possível enviar o email. Tente de novo dentro de alguns minutos.",
};

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; enviado?: string; erro?: string }>;
}) {
  const params = await searchParams;
  const next = safeNext(params.next);

  const session = await getSession();
  if (session) redirect(next);

  const dev = isDevAuth();
  const authConfigurada = dev || supabaseConfig() !== null;

  async function signInDev(formData: FormData) {
    "use server";
    const email = String(formData.get("email") ?? "")
      .trim()
      .toLowerCase();
    const nome = String(formData.get("nome") ?? "").trim();
    if (!email) throw new Error("Email é obrigatório");

    const user = await prisma.user.upsert({
      where: { email },
      update: nome ? { nome } : {},
      create: { email, nome: nome || email.split("@")[0] },
    });
    await setDevSession(user.id); // recusa fora de dev
    redirect(safeNext(String(formData.get("next") ?? "")));
  }

  async function enviarMagicLink(formData: FormData) {
    "use server";
    const email = String(formData.get("email") ?? "")
      .trim()
      .toLowerCase();
    if (!email) throw new Error("Email é obrigatório");
    const destino = safeNext(String(formData.get("next") ?? ""));
    const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: {
        emailRedirectTo: `${appUrl}/auth/confirm?next=${encodeURIComponent(destino)}`,
        shouldCreateUser: true,
      },
    });
    const qs = new URLSearchParams({ next: destino });
    qs.set(error ? "erro" : "enviado", error ? "envio" : "1");
    redirect(`/sign-in?${qs}`);
  }

  return (
    <main className="mx-auto max-w-md p-6 mt-16">
      <Card>
        <CardHeader>
          <CardTitle>Entrar</CardTitle>
          <CardDescription>
            {dev
              ? "Modo de desenvolvimento: basta indicar email e nome — não é enviado magic link."
              : "Indique o seu email. Vai receber um link para entrar, sem password."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {params.erro && MENSAGENS_ERRO[params.erro] && (
            <p className="text-sm text-destructive">{MENSAGENS_ERRO[params.erro]}</p>
          )}

          {!authConfigurada && (
            <p className="text-sm text-destructive">
              O login ainda não está configurado neste ambiente (faltam as variáveis do Supabase).
            </p>
          )}

          {authConfigurada && !dev && params.enviado && (
            <p className="text-sm">
              Enviámos um link para o seu email. Abra-o para entrar — pode fazê-lo noutro
              dispositivo. Se não o encontrar, veja a pasta de spam.
            </p>
          )}

          {dev && (
            <form action={signInDev} className="space-y-4">
              <input type="hidden" name="next" value={next} />
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  name="email"
                  type="email"
                  required
                  placeholder="exemplo@email.pt"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="nome">Nome (se for primeira vez)</Label>
                <Input id="nome" name="nome" placeholder="O seu nome completo" />
              </div>
              <Button type="submit" className="w-full">
                Entrar
              </Button>
            </form>
          )}

          {authConfigurada && !dev && !params.enviado && (
            <form action={enviarMagicLink} className="space-y-4">
              <input type="hidden" name="next" value={next} />
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  name="email"
                  type="email"
                  required
                  placeholder="exemplo@email.pt"
                />
              </div>
              <Button type="submit" className="w-full">
                Enviar link de entrada
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
