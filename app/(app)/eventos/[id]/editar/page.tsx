import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { SessionForm } from "@/components/session-form";
import { canManage, requireUser } from "@/lib/auth";
import { groupCash } from "@/lib/cash";
import { db } from "@/lib/db";

export const metadata = { title: "Editar vôlei" };

export default async function EditEventPage({ params }: PageProps<"/eventos/[id]/editar">) {
  const { id } = await params;
  const user = await requireUser({ next: `/eventos/${id}/editar` });
  const session = await db.gameSession.findUnique({
    where: { id },
    include: { managers: { select: { userId: true } } },
  });
  if (!session) notFound();
  if (!canManage(user, session)) redirect(`/eventos/${id}`);
  const { balance } = await groupCash(session.groupId, session.id);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link href={`/eventos/${session.id}`} className="link link-hover text-sm">← Voltar para o vôlei</Link>
        <h1 className="text-3xl font-bold tracking-tight mt-1">Editar vôlei</h1>
      </div>
      <div className="card bg-base-100 shadow-sm">
        <div className="card-body p-5 sm:p-6">
          <SessionForm values={session} submitLabel="Salvar" cashAvailableCents={balance} />
        </div>
      </div>
    </div>
  );
}
