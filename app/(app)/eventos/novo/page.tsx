import Link from "next/link";
import { redirect } from "next/navigation";
import { CreateEventTour } from "@/components/create-event-tour";
import { defaultDeadline, SessionForm } from "@/components/session-form";
import { requireUser } from "@/lib/auth";
import { groupCash } from "@/lib/cash";
import { db } from "@/lib/db";
import { nextOccurrence, WEEKDAYS } from "@/lib/format";

export const metadata = { title: "Organizar vôlei" };

export default async function NewEventPage({ searchParams }: PageProps<"/eventos/novo">) {
  const user = await requireUser();
  const { modelo, tutorial, grupo } = await searchParams;
  const [templates, groups] = await Promise.all([
    db.sessionTemplate.findMany({ where: { ownerId: user.id }, orderBy: { name: "asc" } }),
    db.group.findMany({
      where: { members: { some: { userId: user.id } } },
      orderBy: { name: "asc" },
      select: { id: true, name: true, _count: { select: { members: true } } },
    }),
  ]);
  const selected = templates.find((t) => t.id === modelo);
  // Com um grupo só, ele já vem escolhido.
  const group = groups.find((g) => g.id === grupo) ?? (groups.length === 1 ? groups[0] : undefined);

  const link = (params: { grupo?: string; modelo?: string }) => {
    const q = new URLSearchParams();
    if (params.grupo) q.set("grupo", params.grupo);
    if (params.modelo) q.set("modelo", params.modelo);
    const s = q.toString();
    return `/eventos/novo${s ? `?${s}` : ""}`;
  };

  // Todo vôlei é de um grupo: sem grupo, primeiro cria (e volta para cá com ele escolhido).
  if (groups.length === 0) redirect(`/grupos/novo?organizar=1${tutorial ? "&tutorial=1" : ""}`);

  const startsAt = selected ? nextOccurrence(selected.weekday, selected.time) : nextOccurrence(null, "19:00");
  const cash = group ? await groupCash(group.id) : null;

  return (
    <div className="flex flex-col gap-6">
      {/* Grupos › organizar: primeiro a pessoa escolhe o grupo, depois preenche o vôlei. */}
      <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-2">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Seus grupos de vôlei</h1>
          <p className="text-sm text-base-content/70 mt-1">Escolha o grupo e organize o vôlei.</p>
        </div>
        <Link href="/grupos/novo" className="btn btn-ghost btn-sm">+ Novo grupo</Link>
      </div>
      {tutorial && <CreateEventTour part="formulario" autoStart />}

      <div className="grid gap-3 sm:grid-cols-2" data-tour="grupo" role="radiogroup" aria-label="Grupo do vôlei">
        {groups.map((g) => {
          const active = g.id === group?.id;
          return (
            <Link
              key={g.id}
              href={link({ grupo: g.id, modelo: selected?.id })}
              replace
              role="radio"
              aria-checked={active}
              className={`flex items-center gap-3 rounded-box border-2 p-4 transition-colors ${
                active
                  ? "border-primary bg-primary/5"
                  : "border-base-300 bg-base-100 hover:border-primary/40"
              }`}
            >
              <span
                className={`grid place-items-center size-10 rounded-box font-bold shrink-0 ${
                  active ? "bg-primary text-primary-content" : "bg-primary/10 text-primary"
                }`}
              >
                {g.name.slice(0, 1).toUpperCase()}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold truncate">{g.name}</span>
                <span className="block text-xs text-base-content/60">{g._count.members} pessoa(s)</span>
              </span>
              <span
                aria-hidden
                className={`grid place-items-center size-5 rounded-full border-2 shrink-0 ${
                  active ? "border-primary bg-primary text-primary-content" : "border-base-300"
                }`}
              >
                {active && <span className="text-[0.6rem] leading-none">✓</span>}
              </span>
            </Link>
          );
        })}
      </div>

      <div className="flex flex-col gap-3" data-tour="modelos">
        <span className="text-sm text-base-content/70">Começar a partir de um modelo:</span>
        <div className="flex flex-wrap gap-2">
          {templates.map((t) => (
            <Link
              key={t.id}
              href={link({ grupo: group?.id, modelo: t.id })}
              className={`btn btn-sm ${t.id === selected?.id ? "btn-primary" : "btn-outline"}`}
              replace
            >
              {t.name}
              {t.weekday != null && <span className="opacity-70">· {WEEKDAYS[t.weekday].slice(0, 3)}</span>}
            </Link>
          ))}
          {selected && (
            <Link href={link({ grupo: group?.id })} className="btn btn-sm btn-ghost" replace>
              Em branco
            </Link>
          )}
          <Link href="/modelos/novo" className="btn btn-sm btn-ghost">
            + Novo modelo
          </Link>
        </div>
      </div>

      <div className="card bg-base-100 shadow-sm">
        <div className="card-body p-5 sm:p-6">
          {!group ? (
            <p className="text-base-content/70">Escolha acima em qual grupo vai ser o vôlei.</p>
          ) : (
            <SessionForm
              key={`${group.id}-${selected?.id ?? "blank"}`}
              submitLabel="Organizar vôlei"
              cashAvailableCents={cash?.balance}
              values={{
                groupId: group.id,
                templateId: selected?.id ?? null,
                title: selected?.name ?? "",
                location: selected?.location ?? "",
                startsAt,
                signupDeadline: defaultDeadline(startsAt),
                capacity: selected?.capacity ?? null,
                courtPriceCents: selected?.courtPriceCents ?? null,
                cashUsedCents: 0,
                notes: selected?.notes ?? "",
              }}
            />
          )}
          <p className="text-xs text-base-content/60">Você já entra na lista do vôlei que organizar.</p>
        </div>
      </div>
    </div>
  );
}
