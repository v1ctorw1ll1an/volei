import { Avatar } from "@/components/avatar";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { ShareLink } from "@/components/share-link";
import { canManage, getMembership, isOwner, requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { syncFrozenPrice } from "@/lib/freeze";
import { formatBRL, formatDateTime, formatDateTimeLong } from "@/lib/format";
import { amountToSplit, deadlinePassed, priceAtDeadline } from "@/lib/pricing";
import {
  describeSession,
  PAYMENT_BADGE,
  PAYMENT_LABEL,
  STATUS_BADGE,
  STATUS_LABEL,
} from "@/lib/session-view";
import { formatWhatsapp, whatsappLink } from "@/lib/whatsapp";
import { addManager, deleteSession, removeManager, setSessionStatus } from "@/lib/actions/sessions";
import {
  addToSession,
  confirmPayment,
  joinSession,
  leaveSession,
  markPaid,
  moveSignup,
  rejectPayment,
  removeSignup,
  unmarkPaid,
} from "@/lib/actions/signups";

export default async function EventPage({ params }: PageProps<"/eventos/[id]">) {
  const { id } = await params;
  const user = await requireUser({ next: `/eventos/${id}` });

  // O prazo pode ter passado desde a última visita: congela o valor antes de mostrar.
  await syncFrozenPrice(id);
  const session = await db.gameSession.findUnique({
    where: { id },
    include: {
      group: { select: { id: true, name: true } },
      createdBy: { select: { name: true } },
      managers: { include: { user: { select: { id: true, name: true, avatarUpdatedAt: true } } }, orderBy: { createdAt: "asc" } },
      signups: { include: { user: { select: { id: true, name: true, whatsapp: true, avatarUpdatedAt: true } } } },
    },
  });
  if (!session) notFound();

  const isManager = canManage(user, session);
  const owner = isOwner(user, session);
  const { confirmed, waitlist, price, frozen, mine, spotsLeft } = describeSession(session, user.id);
  const passed = deadlinePassed(session);
  // Quem ainda não entrou vê os dados e os números, mas não quem participa.
  const canSeeList = isManager || mine !== null || (await getMembership(session.groupId, user.id)) !== null;
  const isOpen = session.status === "OPEN";
  const sessionIdField = { sessionId: session.id };
  const whenShort = formatDateTime(session.startsAt);
  const deadlineShort = formatDateTime(session.signupDeadline);
  const isLate = (s: { createdAt: Date }) => s.createdAt.getTime() > session.signupDeadline.getTime();
  const splitCount = passed ? priceAtDeadline(session, session.signups).count : confirmed.length;
  // Até o prazo o valor por pessoa fica oculto para quem participa (só a organização vê a estimativa).
  const showPrice = frozen || isManager;
  const managerIds = new Set([session.createdById, ...session.managers.map((m) => m.userId)]);

  // Organização: membros do grupo para adicionar na lista / virar admin, e o histórico de removidos.
  const [members, removals] = isManager
    ? await Promise.all([
        db.user.findMany({
          where: { active: true, groupMemberships: { some: { groupId: session.groupId } } },
          orderBy: { name: "asc" },
          select: { id: true, name: true },
        }),
        db.signupRemoval.findMany({
          where: { sessionId: session.id },
          include: { user: { select: { name: true } }, removedBy: { select: { name: true } } },
          orderBy: { createdAt: "desc" },
        }),
      ])
    : [[], []];
  const inList = new Set(session.signups.map((s) => s.userId));
  const addable = members.filter((m) => !inList.has(m.id));
  const promotable = members.filter((m) => !managerIds.has(m.id));

  const paidCount = confirmed.filter((s) => s.paymentStatus === "CONFIRMED").length;
  const pendingCount = confirmed.filter((s) => s.paymentStatus === "PENDING").length;
  const collected = price != null ? paidCount * price : 0;
  const toCash = frozen ? Math.max(0, collected - amountToSplit(session)) : 0;

  type Row = (typeof confirmed)[number];
  const renderRow = (s: Row, index: number, inConfirmed: boolean) => (
    <li key={s.id} className="list-row items-center py-3 px-4">
      <div className="flex items-center gap-2.5">
        <span className="text-base-content/50 tabular-nums text-sm w-5 text-right">{index + 1}</span>
        <Avatar user={s.user} size="size-9" className="text-sm" />
      </div>
      <div className="min-w-0 list-col-grow">
        <div className={`truncate ${s.userId === user.id ? "font-semibold" : ""}`}>
          {s.user.name}
          {s.userId === user.id && " (você)"}
        </div>
        <div className="flex flex-wrap items-center gap-1 mt-1">
          {inConfirmed && (
            <span className={`badge badge-xs ${PAYMENT_BADGE[s.paymentStatus]}`}>
              {PAYMENT_LABEL[s.paymentStatus]}
            </span>
          )}
          {managerIds.has(s.userId) && <span className="badge badge-xs badge-accent">organiza</span>}
          {isLate(s) && <span className="badge badge-xs badge-outline">depois do prazo</span>}
          {isManager && s.user.whatsapp && s.userId !== user.id && (
            <a
              href={whatsappLink(
                s.user.whatsapp,
                `Oi, ${s.user.name.split(" ")[0]}! Sobre o ${session.title} (${whenShort})…`,
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="link link-success text-xs"
              title={formatWhatsapp(s.user.whatsapp)}
            >
              WhatsApp
            </a>
          )}
        </div>
      </div>
      {isManager ? (
        // No celular os botões vão para uma segunda linha (list-col-wrap); em telas largas ficam à direita.
        <div className="list-col-wrap sm:row-start-auto flex flex-wrap items-center justify-start sm:justify-end gap-1">
          {inConfirmed && s.paymentStatus !== "CONFIRMED" && (
            <ActionForm action={confirmPayment} hidden={{ signupId: s.id }} inlineFeedback>
              <SubmitButton className="btn btn-success btn-xs">
                {s.paymentStatus === "PENDING" ? "Confirmar" : "Marcar pago"}
              </SubmitButton>
            </ActionForm>
          )}
          {inConfirmed && s.paymentStatus !== "UNPAID" && (
            <ActionForm action={rejectPayment} hidden={{ signupId: s.id }} inlineFeedback>
              <SubmitButton className="btn btn-ghost btn-xs">
                {s.paymentStatus === "PENDING" ? "Rejeitar" : "Desfazer"}
              </SubmitButton>
            </ActionForm>
          )}
          <ActionForm action={moveSignup} hidden={{ signupId: s.id, direction: "up" }} inlineFeedback>
            <SubmitButton className="btn btn-ghost btn-xs btn-square">
              <span aria-label="Subir">↑</span>
            </SubmitButton>
          </ActionForm>
          <ActionForm action={moveSignup} hidden={{ signupId: s.id, direction: "down" }} inlineFeedback>
            <SubmitButton className="btn btn-ghost btn-xs btn-square">
              <span aria-label="Descer">↓</span>
            </SubmitButton>
          </ActionForm>
          <ActionForm
            action={removeSignup}
            hidden={{ signupId: s.id }}
            confirm={{
              title: `Remover ${s.user.name}?`,
              message:
                "A pessoa sai da lista e fica registrada no histórico de removidos. Ela pode entrar de novo pelo link.",
              confirmLabel: "Remover",
              tone: "danger",
            }}
            inlineFeedback
          >
            <SubmitButton className="btn btn-ghost btn-xs btn-square text-error">
              <span aria-label="Remover" title="Remover da lista">✕</span>
            </SubmitButton>
          </ActionForm>
        </div>
      ) : (
        <span />
      )}
    </li>
  );

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link href={`/grupos/${session.group.id}`} className="link link-hover text-sm">← {session.group.name}</Link>
        <div className="flex items-start justify-between gap-2 mt-1">
          <h1 className="text-3xl font-bold tracking-tight">{session.title}</h1>
          <span className={`badge ${STATUS_BADGE[session.status]}`}>{STATUS_LABEL[session.status]}</span>
        </div>
        <p className="text-base-content/70 first-letter:uppercase">{formatDateTimeLong(session.startsAt)}</p>
        <p className="text-base-content/70">{session.location}</p>
        <p className="text-sm text-base-content/60">
          Organizado por {session.createdById === user.id ? "você" : session.createdBy.name}
          {session.managers.length > 0 && <> · admins: {session.managers.map((m) => m.user.name).join(", ")}</>}
        </p>
        {session.notes && <p className="mt-2 whitespace-pre-line text-sm">{session.notes}</p>}
      </div>

      <div className="stats stats-horizontal bg-base-100 shadow-sm w-full">
        <div className="stat px-4 py-3">
          <div className="stat-title">Por pessoa</div>
          {showPrice ? (
            <>
              <div className="stat-value text-2xl text-primary">{formatBRL(price)}</div>
              <div className="stat-desc whitespace-normal">
                {frozen ? "valor fechado no prazo" : `estimativa · só a organização vê até ${deadlineShort}`}
              </div>
            </>
          ) : (
            <>
              <div className="stat-value text-xl text-base-content/70 flex items-center gap-2">
                <span aria-hidden>⏳</span> Em breve
              </div>
              <div className="stat-desc whitespace-normal">
                aparece quando todos entrarem · {deadlineShort}
              </div>
            </>
          )}
        </div>
        <div className="stat px-4 py-3">
          <div className="stat-title">Confirmados</div>
          <div className="stat-value text-2xl">
            {confirmed.length}
            {session.capacity != null && <span className="text-base font-normal">/{session.capacity}</span>}
          </div>
          <div className="stat-desc">
            {spotsLeft == null
              ? "sem limite"
              : spotsLeft > 0
                ? `${spotsLeft} vaga(s)`
                : `lotado · ${waitlist.length} na espera`}
          </div>
        </div>
      </div>

      {!showPrice ? (
        <p className="text-sm text-base-content/70 -mt-2">
          O valor por pessoa será mostrado em {deadlineShort}, quando a lista fechar e todos os participantes tiverem
          entrado. Quem entrar depois disso paga o mesmo valor.
        </p>
      ) : (
        <p className="text-sm text-base-content/70 -mt-2">
          Quadra {formatBRL(session.courtPriceCents)}
          {session.cashUsedCents > 0 && <> − {formatBRL(session.cashUsedCents)} do caixa do grupo</>}
          {splitCount > 0 && <> ÷ {splitCount} {passed ? "na lista no prazo" : "na lista agora"}</>}.{" "}
          {passed
            ? "Quem entrou depois do prazo paga o mesmo valor; a sobra vai para o caixa do grupo."
            : `No prazo (${deadlineShort}) o valor congela.`}
        </p>
      )}

      {session.status !== "CANCELED" && (
        <div className="card bg-base-100 shadow-sm">
          <div className="card-body p-5 sm:p-6 gap-3">
            {!mine ? (
              isOpen ? (
                <ActionForm action={joinSession} hidden={sessionIdField} className="flex flex-col gap-3">
                  <SubmitButton className="btn btn-primary w-full">
                    {spotsLeft === 0 ? "Entrar na lista de espera" : "Entrar na lista"}
                  </SubmitButton>
                  <p className="text-xs text-center text-base-content/60">
                    {passed
                      ? `O prazo já passou: você paga ${formatBRL(price)}, o valor fechado.`
                      : `Ao entrar você também passa a fazer parte do grupo ${session.group.name}.`}
                  </p>
                </ActionForm>
              ) : (
                <p className="text-sm text-base-content/70">As inscrições estão encerradas.</p>
              )
            ) : (
              <>
                <p>
                  {mine.state === "in" ? (
                    <>Você está <strong>confirmado(a)</strong> — {mine.position}º da lista.</>
                  ) : (
                    <>Você é o <strong>{mine.position}º na lista de espera</strong>. Se alguém sair, você sobe.</>
                  )}
                </p>
                {mine.state === "in" && (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`badge ${PAYMENT_BADGE[mine.signup.paymentStatus]}`}>
                      {PAYMENT_LABEL[mine.signup.paymentStatus]}
                    </span>
                    {mine.signup.paymentStatus === "UNPAID" &&
                      (frozen ? (
                        <ActionForm action={markPaid} hidden={sessionIdField} className="flex flex-col gap-2 w-full">
                          <SubmitButton className="btn btn-success w-full">
                            Paguei {price != null && formatBRL(price)}
                          </SubmitButton>
                        </ActionForm>
                      ) : (
                        <p className="text-sm text-base-content/70 w-full">
                          O valor fecha em {deadlineShort}. Depois disso é só pagar e marcar “Paguei”.
                        </p>
                      ))}
                    {mine.signup.paymentStatus === "PENDING" && (
                      <>
                        <ActionForm action={unmarkPaid} hidden={sessionIdField}>
                          <SubmitButton className="btn btn-ghost btn-sm">Desfazer “paguei”</SubmitButton>
                        </ActionForm>
                        <p className="text-sm text-base-content/70 w-full">
                          Mande o comprovante no WhatsApp; quem organiza vai confirmar.
                        </p>
                      </>
                    )}
                  </div>
                )}
                {isOpen && mine.signup.paymentStatus !== "CONFIRMED" && (!passed || isLate(mine.signup)) && (
                  <ActionForm
                    action={leaveSession}
                    hidden={sessionIdField}
                    confirm={{
                      title: "Sair da lista?",
                      message:
                        mine.state === "in"
                          ? "Sua vaga fica livre e o primeiro da lista de espera entra no seu lugar."
                          : "Você perde seu lugar na lista de espera.",
                      confirmLabel: "Sair da lista",
                      tone: "danger",
                    }}
                    className="flex flex-col gap-3"
                  >
                    <SubmitButton className="btn btn-outline btn-error btn-sm">Sair da lista</SubmitButton>
                  </ActionForm>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {canSeeList && session.status !== "CANCELED" && (
        <ShareLink
          path={`/eventos/${session.id}`}
          title={session.title}
          message={`🏐 ${session.title} — ${whenShort}\nEntre na lista até ${deadlineShort} pelo link:`}
          heading="Convide a turma"
          description="Quem abrir o link faz login ou cadastro e entra na lista (e no grupo)."
        />
      )}

      {canSeeList && (
        <>
          <section className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">Lista ({confirmed.length})</h2>
              {isManager && confirmed.length > 0 && (
                <span className="text-xs text-base-content/70">
                  {paidCount} pago(s) · {pendingCount} aguardando ·{" "}
                  {confirmed.length - paidCount - pendingCount} não pago(s)
                </span>
              )}
            </div>
            {confirmed.length === 0 ? (
              <p className="text-sm text-base-content/70">Ninguém na lista ainda.</p>
            ) : (
              <ul className="list bg-base-100 rounded-box shadow-sm">
                {confirmed.map((s, i) => renderRow(s, i, true))}
              </ul>
            )}
          </section>

          {waitlist.length > 0 && (
            <section className="flex flex-col gap-3">
              <h2 className="font-semibold">Lista de espera ({waitlist.length})</h2>
              <ul className="list bg-base-100 rounded-box shadow-sm">
                {waitlist.map((s, i) => renderRow(s, i, false))}
              </ul>
            </section>
          )}
        </>
      )}

      {isManager && (
        <section className="card bg-base-100 shadow-sm">
          <div className="card-body p-5 sm:p-6 gap-4">
            <h2 className="card-title text-base">Organização</h2>

            {frozen && (
              <p className="text-sm">
                Recebido: <strong>{formatBRL(collected)}</strong> de {formatBRL(amountToSplit(session))}
                {toCash > 0 && (
                  <>
                    {" "}· <span className="text-success">{formatBRL(toCash)} para o caixa do grupo</span>
                  </>
                )}
              </p>
            )}

            {addable.length > 0 && (
              <ActionForm action={addToSession} hidden={sessionIdField} className="flex flex-wrap gap-2">
                <select name="userId" className="select select-sm flex-1 min-w-40" required defaultValue="">
                  <option value="" disabled>Adicionar alguém do grupo…</option>
                  {addable.map((u) => (
                    <option key={u.id} value={u.id}>{u.name}</option>
                  ))}
                </select>
                <SubmitButton className="btn btn-sm btn-primary">Adicionar</SubmitButton>
              </ActionForm>
            )}

            {/* Um único formulário para os três status, para a mensagem não sumir quando o botão muda. */}
            <ActionForm action={setSessionStatus} hidden={{ id: session.id }} className="flex flex-wrap gap-2">
              <Link href={`/eventos/${session.id}/editar`} className="btn btn-sm">Editar</Link>
              {session.status === "OPEN" && (
                <SubmitButton
                  name="status"
                  value="CLOSED"
                  className="btn btn-sm btn-neutral"
                  confirm={{
                    title: "Encerrar as inscrições?",
                    message: "Ninguém mais consegue entrar na lista. O valor por pessoa continua seguindo o prazo.",
                    confirmLabel: "Encerrar inscrições",
                  }}
                >
                  Encerrar inscrições
                </SubmitButton>
              )}
              {session.status !== "OPEN" && (
                <SubmitButton name="status" value="OPEN" className="btn btn-sm">Reabrir</SubmitButton>
              )}
              {session.status !== "CANCELED" && (
                <SubmitButton
                  name="status"
                  value="CANCELED"
                  className="btn btn-sm btn-warning btn-outline"
                  confirm={{
                    title: "Cancelar este vôlei?",
                    message: "O jogo aparece como cancelado para todos e não entra no caixa do grupo. Dá para reabrir depois.",
                    confirmLabel: "Cancelar vôlei",
                    tone: "danger",
                  }}
                >
                  Cancelar vôlei
                </SubmitButton>
              )}
            </ActionForm>
            {owner && (
              <div className="flex flex-wrap gap-2">
                <ActionForm
                  action={deleteSession}
                  hidden={{ id: session.id }}
                  confirm={{
                    title: "Excluir o vôlei?",
                    message: "O vôlei e toda a lista (inclusive os pagamentos) serão apagados. Isso não pode ser desfeito.",
                    confirmLabel: "Excluir",
                    tone: "danger",
                  }}
                >
                  <SubmitButton className="btn btn-sm btn-error btn-ghost">Excluir</SubmitButton>
                </ActionForm>
              </div>
            )}

            <div className="flex flex-col gap-3">
              <h3 className="text-sm font-semibold">Admins do vôlei</h3>
              <p className="text-xs text-base-content/60">
                Admins ajudam a organizar: lista, pagamentos e edição. {owner ? "Só você" : "Só quem criou"} escolhe os admins.
              </p>
              <ul className="flex flex-col gap-1 text-sm">
                <li>{session.createdBy.name} <span className="text-base-content/60">(criou)</span></li>
                {session.managers.map((m) => (
                  <li key={m.id} className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 min-w-0">
                      <Avatar user={m.user} size="size-6" className="text-[0.65rem]" />
                      <span className="truncate">{m.user.name}</span>
                    </span>
                    {owner && (
                      <ActionForm action={removeManager} hidden={{ sessionId: session.id, userId: m.userId }} inlineFeedback>
                        <SubmitButton className="btn btn-ghost btn-xs">Tirar admin</SubmitButton>
                      </ActionForm>
                    )}
                  </li>
                ))}
              </ul>
              {owner && promotable.length > 0 && (
                <ActionForm action={addManager} hidden={sessionIdField} className="flex flex-wrap gap-2">
                  <select name="userId" className="select select-sm flex-1 min-w-40" required defaultValue="">
                    <option value="" disabled>Tornar admin…</option>
                    {promotable.map((u) => (
                      <option key={u.id} value={u.id}>{u.name}</option>
                    ))}
                  </select>
                  <SubmitButton className="btn btn-sm">Tornar admin</SubmitButton>
                </ActionForm>
              )}
            </div>

            {removals.length > 0 && (
              <div className="flex flex-col gap-3">
                <h3 className="text-sm font-semibold">Removidos ({removals.length})</h3>
                <ul className="flex flex-col gap-1 text-sm">
                  {removals.map((r) => (
                    <li key={r.id} className="flex flex-wrap items-center justify-between gap-x-2">
                      <span>{r.user.name}</span>
                      <span className="text-xs text-base-content/60">
                        {formatDateTime(r.createdAt)}
                        {r.removedBy && <> · por {r.removedBy.name}</>}
                        {r.paymentStatus !== "UNPAID" && <> · estava {PAYMENT_LABEL[r.paymentStatus].toLowerCase()}</>}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
