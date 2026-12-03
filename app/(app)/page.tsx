import Link from "next/link";
import { CreateEventTour } from "@/components/create-event-tour";
import { PwaPrompt } from "@/components/pwa";
import { SessionCard } from "@/components/session-card";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { upcomingCutoff } from "@/lib/session-view";

const cardInclude = {
  signups: { select: { userId: true, sortKey: true, createdAt: true, paymentStatus: true } },
  managers: { select: { userId: true } },
  group: { select: { name: true } },
} as const;

export default async function HomePage({ searchParams }: PageProps<"/">) {
  const user = await requireUser();
  const { tutorial } = await searchParams;
  const cutoff = upcomingCutoff();
  // Vôleis dos meus grupos e os de que participo.
  const mine = {
    OR: [{ group: { members: { some: { userId: user.id } } } }, { signups: { some: { userId: user.id } } }],
  };

  const [groups, upcoming, recent] = await Promise.all([
    db.group.findMany({
      where: { members: { some: { userId: user.id } } },
      orderBy: { name: "asc" },
      include: { _count: { select: { members: true } } },
    }),
    db.gameSession.findMany({
      where: { ...mine, startsAt: { gte: cutoff } },
      orderBy: { startsAt: "asc" },
      include: cardInclude,
    }),
    db.gameSession.findMany({
      where: { ...mine, startsAt: { lt: cutoff }, status: { not: "CANCELED" } },
      orderBy: { startsAt: "desc" },
      take: 5,
      include: cardInclude,
    }),
  ]);

  return (
    <div className="flex flex-col gap-10">
      <PwaPrompt />
      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-3">
          <h1 className="text-3xl font-bold tracking-tight">Meus grupos</h1>
          <Link href="/grupos/novo" className="btn btn-ghost btn-sm">+ Criar grupo</Link>
        </div>
        {groups.length === 0 ? (
          <div className="card bg-base-100 shadow-sm">
            <div className="card-body p-5 sm:p-6 text-base-content/70">
              <p>Você ainda não está em nenhum grupo do vôlei.</p>
              <p className="text-sm">Crie o grupo da turma e mande o link — ou abra o link que alguém te mandou.</p>
            </div>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {groups.map((g) => (
              <Link
                key={g.id}
                href={`/grupos/${g.id}`}
                className="card bg-base-100 border border-base-300/50 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-lg hover:border-primary/30"
              >
                <div className="card-body p-5 sm:p-6 flex-row items-center gap-4">
                  <span className="grid place-items-center size-12 rounded-box bg-primary/10 text-primary text-lg font-bold shrink-0">
                    {g.name.slice(0, 1).toUpperCase()}
                  </span>
                  <div className="min-w-0">
                    <h2 className="font-semibold truncate">{g.name}</h2>
                    <p className="text-sm text-base-content/60">{g._count.members} pessoa(s)</p>
                  </div>
                  <span aria-hidden className="ml-auto text-base-content/40">›</span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-3">
          <h2 className="text-xl font-bold">Próximos vôleis</h2>
          <div className="flex items-center gap-1">
            <CreateEventTour part="inicio" autoStart={tutorial === "criar-evento"} hasGroup={groups.length > 0} />
            <Link href="/eventos/novo" className="btn btn-primary btn-sm" data-tour="novo-evento">
              Organizar vôlei
            </Link>
          </div>
        </div>
        {upcoming.length === 0 ? (
          <div className="card bg-base-100 shadow-sm">
            <div className="card-body p-5 sm:p-6 text-base-content/70">
              <p>Nenhum vôlei marcado por enquanto.</p>
            </div>
          </div>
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
    </div>
  );
}
