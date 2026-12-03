import { Avatar } from "@/components/avatar";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { SessionCard } from "@/components/session-card";
import { ShareLink } from "@/components/share-link";
import { getMembership, isSuperadmin, requireUser } from "@/lib/auth";
import { groupCash } from "@/lib/cash";
import { db } from "@/lib/db";
import { formatBRL, formatDateTime } from "@/lib/format";
import { upcomingCutoff } from "@/lib/session-view";
import { joinGroup, removeMember, renameGroup, setMemberRole } from "@/lib/actions/groups";

const cardInclude = {
  signups: { select: { userId: true, sortKey: true, createdAt: true, paymentStatus: true } },
  managers: { select: { userId: true } },
} as const;

export default async function GroupPage({ params }: PageProps<"/grupos/[id]">) {
  const { id } = await params;
  const user = await requireUser({ next: `/grupos/${id}` });
  const group = await db.group.findUnique({
    where: { id },
    include: { createdBy: { select: { name: true } }, _count: { select: { members: true } } },
  });
  if (!group) notFound();

  const membership = await getMembership(group.id, user.id);
  const isMember = membership !== null || isSuperadmin(user);
  const isAdmin = membership?.role === "ADMIN" || isSuperadmin(user);

  if (!isMember) {
    return (
      <div className="flex flex-col gap-4 items-center text-center py-8">
        <h1 className="text-3xl font-bold tracking-tight">{group.name}</h1>
        <p className="text-base-content/70">
          Grupo do vôlei criado por {group.createdBy.name} · {group._count.members} pessoa(s)
        </p>
        <ActionForm action={joinGroup} hidden={{ groupId: group.id }} className="flex flex-col gap-2 w-full max-w-xs">
          <SubmitButton className="btn btn-primary w-full">Entrar no grupo</SubmitButton>
        </ActionForm>
      </div>
    );
  }

  const cutoff = upcomingCutoff();
  const [upcoming, recent, members, cash] = await Promise.all([
    db.gameSession.findMany({
      where: { groupId: group.id, startsAt: { gte: cutoff } },
      orderBy: { startsAt: "asc" },
      include: cardInclude,
    }),
    db.gameSession.findMany({
      where: { groupId: group.id, startsAt: { lt: cutoff }, status: { not: "CANCELED" } },
      orderBy: { startsAt: "desc" },
      take: 5,
      include: cardInclude,
    }),
    db.groupMember.findMany({
      where: { groupId: group.id },
      include: { user: { select: { id: true, name: true, avatarUpdatedAt: true } } },
      orderBy: [{ role: "asc" }, { createdAt: "asc" }],
    }),
    groupCash(group.id),
  ]);

  return (
    <div className="flex flex-col gap-10">
      <div>
        <Link href="/" className="link link-hover text-sm">← Início</Link>
        <h1 className="text-3xl font-bold tracking-tight mt-1">{group.name}</h1>
        <p className="text-sm text-base-content/60">
          Criado por {group.createdById === user.id ? "você" : group.createdBy.name} · {members.length} pessoa(s)
        </p>
      </div>

      <div className="stats bg-base-100 shadow-sm w-full">
        <div className="stat px-4 py-3">
          <div className="stat-title">Caixa do grupo</div>
          <div className={`stat-value text-2xl ${cash.balance > 0 ? "text-success" : ""}`}>{formatBRL(cash.balance)}</div>
          <div className="stat-desc whitespace-normal">
            Sobra de quem entra depois do prazo. Dá para usar ao organizar um vôlei.
          </div>
        </div>
      </div>

      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-3">
          <h2 className="text-xl font-bold">Próximos vôleis</h2>
          <Link href={`/eventos/novo?grupo=${group.id}`} className="btn btn-primary btn-sm">Organizar vôlei</Link>
        </div>
        {upcoming.length === 0 ? (
          <p className="text-sm text-base-content/70">Nenhum vôlei marcado. Que tal organizar um?</p>
        ) : (
          upcoming.map((s) => <SessionCard key={s.id} session={s} userId={user.id} />)
        )}
      </section>

      {recent.length > 0 && (
        <section className="flex flex-col gap-4">
          <h2 className="text-lg font-semibold text-base-content/80">Anteriores</h2>
          {recent.map((s) => (
            <SessionCard key={s.id} session={s} userId={user.id} />
          ))}
        </section>
      )}

      <ShareLink
        path={`/grupos/${group.id}`}
        title={group.name}
        message={`🏐 Entre no grupo ${group.name} pelo link:`}
        heading="Chame a turma para o grupo"
        description="Quem abrir o link faz login ou cadastro e entra no grupo."
      />

      {cash.entries.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="font-semibold">Movimentos do caixa</h2>
          <ul className="list bg-base-100 rounded-box shadow-sm">
            {cash.entries.map((e) => (
              <li key={e.sessionId} className="list-row items-center py-3 px-4">
                <div className="list-col-grow min-w-0">
                  <Link href={`/eventos/${e.sessionId}`} className="link link-hover truncate">{e.title}</Link>
                  <div className="text-xs text-base-content/60 first-letter:uppercase">{formatDateTime(e.startsAt)}</div>
                </div>
                <div className="text-right text-sm tabular-nums">
                  {e.inCents > 0 && <div className="text-success">+ {formatBRL(e.inCents)}</div>}
                  {e.outCents > 0 && <div className="text-error">− {formatBRL(e.outCents)}</div>}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="flex flex-col gap-3">
        <h2 className="font-semibold">Pessoas ({members.length})</h2>
        <ul className="list bg-base-100 rounded-box shadow-sm">
          {members.map((m) => {
            const isCreator = m.userId === group.createdById;
            return (
              <li key={m.id} className="list-row items-center py-3 px-4">
                <Avatar user={m.user} size="size-9" className="text-sm" />
                <div className="list-col-grow min-w-0">
                  <span className={m.userId === user.id ? "font-semibold" : ""}>
                    {m.user.name}
                    {m.userId === user.id && " (você)"}
                  </span>
                  {m.role === "ADMIN" && <span className="badge badge-xs badge-accent ml-2">admin</span>}
                </div>
                {isAdmin && !isCreator && m.userId !== user.id ? (
                  <div className="flex gap-1">
                    <ActionForm
                      action={setMemberRole}
                      hidden={{ groupId: group.id, userId: m.userId, role: m.role === "ADMIN" ? "MEMBER" : "ADMIN" }}
                      inlineFeedback
                    >
                      <SubmitButton className="btn btn-ghost btn-xs">
                        {m.role === "ADMIN" ? "Tirar admin" : "Tornar admin"}
                      </SubmitButton>
                    </ActionForm>
                    <ActionForm
                      action={removeMember}
                      hidden={{ groupId: group.id, userId: m.userId }}
                      confirm={{
                        title: `Remover ${m.user.name} do grupo?`,
                        message: "A pessoa sai do grupo, mas continua nas listas em que já está. Ela pode voltar pelo link.",
                        confirmLabel: "Remover",
                        tone: "danger",
                      }}
                      inlineFeedback
                    >
                      <SubmitButton className="btn btn-ghost btn-xs text-error">Remover</SubmitButton>
                    </ActionForm>
                  </div>
                ) : (
                  <span />
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <section className="flex flex-col gap-4">
        {isAdmin && (
          <ActionForm action={renameGroup} hidden={{ groupId: group.id }} className="flex flex-wrap gap-2">
            <input name="name" defaultValue={group.name} maxLength={60} required className="input input-sm flex-1 min-w-40" />
            <SubmitButton className="btn btn-sm">Renomear grupo</SubmitButton>
          </ActionForm>
        )}
        {membership && group.createdById !== user.id && (
          <ActionForm
            action={removeMember}
            hidden={{ groupId: group.id, userId: user.id }}
            confirm={{
              title: "Sair do grupo?",
              message: "Você deixa de ver os vôleis do grupo. Dá para voltar pelo link.",
              confirmLabel: "Sair do grupo",
              tone: "danger",
            }}
          >
            <SubmitButton className="btn btn-sm btn-ghost text-error">Sair do grupo</SubmitButton>
          </ActionForm>
        )}
      </section>
    </div>
  );
}
