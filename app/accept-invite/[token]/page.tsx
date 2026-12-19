import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { recordAudit } from "@/lib/audit";
import { consumirConvite, hashToken } from "@/lib/auth/invite";
import { getSession, requireSession } from "@/lib/auth/session";
import { AuditAction } from "@/lib/constants";
import { prisma } from "@/lib/db";
import Link from "next/link";
import { redirect } from "next/navigation";

export default async function AcceptInvitePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;

  const convite = await prisma.convite.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { condominio: true },
  });

  if (!convite) {
    return (
      <main className="mx-auto max-w-md p-6 mt-16">
        <Card>
          <CardHeader>
            <CardTitle>Convite inválido</CardTitle>
          </CardHeader>
          <CardContent>
            <p>Este convite não existe ou já foi usado.</p>
          </CardContent>
        </Card>
      </main>
    );
  }
  if (convite.acceptedAt) {
    return (
      <main className="mx-auto max-w-md p-6 mt-16">
        <Card>
          <CardHeader>
            <CardTitle>Convite já usado</CardTitle>
          </CardHeader>
          <CardContent>
            <p>Este convite já foi aceite. Pode fazer login.</p>
          </CardContent>
        </Card>
      </main>
    );
  }
  if (convite.expiresAt < new Date()) {
    return (
      <main className="mx-auto max-w-md p-6 mt-16">
        <Card>
          <CardHeader>
            <CardTitle>Convite expirado</CardTitle>
          </CardHeader>
          <CardContent>
            <p>Peça ao administrador para enviar um novo convite.</p>
          </CardContent>
        </Card>
      </main>
    );
  }

  const session = await getSession();

  if (!session) {
    return (
      <main className="mx-auto max-w-md p-6 mt-16">
        <Card>
          <CardHeader>
            <CardTitle>Aceitar convite</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm">
              Foi convidado para o condomínio <b>{convite.condominio.nome}</b>. Para aceitar, entre
              com o email <b>{convite.email}</b>.
            </p>
            <Button asChild className="w-full">
              <Link href={`/sign-in?next=${encodeURIComponent(`/accept-invite/${token}`)}`}>
                Entrar para aceitar
              </Link>
            </Button>
          </CardContent>
        </Card>
      </main>
    );
  }

  if (session.email.toLowerCase() !== convite.email.toLowerCase()) {
    return (
      <main className="mx-auto max-w-md p-6 mt-16">
        <Card>
          <CardHeader>
            <CardTitle>Email diferente</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm">
              Este convite foi enviado para <b>{convite.email}</b>, mas entrou como{" "}
              <b>{session.email}</b>. Saia e entre com o email do convite.
            </p>
            <form action="/api/sign-out" method="post">
              <Button type="submit" variant="outline" className="w-full">
                Sair
              </Button>
            </form>
          </CardContent>
        </Card>
      </main>
    );
  }

  async function aceitar(formData: FormData) {
    "use server";
    const nome = String(formData.get("nome") ?? "").trim();
    if (!nome) throw new Error("Nome obrigatório");

    // Revalidar a sessão dentro da action: não confiar no estado do render.
    const s = await requireSession();
    const { user, membership } = await consumirConvite(token, { email: s.email, nome });
    await prisma.user.update({ where: { id: user.id }, data: { nome } });
    await recordAudit({
      condominioId: membership.condominioId,
      membershipId: membership.id,
      action: AuditAction.CONVITE_ACEITE,
      payload: { email: user.email },
    });
    redirect(`/${membership.condominioId}/dashboard`);
  }

  return (
    <main className="mx-auto max-w-md p-6 mt-16">
      <Card>
        <CardHeader>
          <CardTitle>Aceitar convite</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="mb-4 text-sm">
            Foi convidado para o condomínio <b>{convite.condominio.nome}</b>.
          </p>
          <form action={aceitar} className="space-y-4">
            <div className="space-y-2">
              <Label>Email</Label>
              <Input value={session.email} disabled readOnly />
            </div>
            <div className="space-y-2">
              <Label htmlFor="nome">Seu nome</Label>
              <Input
                id="nome"
                name="nome"
                required
                defaultValue={session.nome}
                placeholder="Nome completo"
              />
            </div>
            <Button type="submit" className="w-full">
              Aceitar convite
            </Button>
          </form>
        </CardContent>
      </Card>
    </main>
  );
}
