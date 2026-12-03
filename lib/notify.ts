import { after } from "next/server";
import { db } from "@/lib/db";
import { formatBRL, formatDateTime } from "@/lib/format";
import { notifyUsers, type PushPayload } from "@/lib/push";
import { splitQueue } from "@/lib/queue";

// Avisos do app por push. Cada função agenda o envio para depois da resposta
// (não atrasa quem clicou) — chame só depois que a alteração deu certo.

function later(work: () => Promise<{ to: string[]; payload: PushPayload } | null>) {
  after(async () => {
    try {
      const msg = await work();
      if (msg) await notifyUsers(msg.to, msg.payload);
    } catch (e) {
      console.error("aviso falhou", e);
    }
  });
}

const eventUrl = (id: string) => `/eventos/${id}`;

/** Vôlei novo no grupo: avisa todos os membros, menos quem organizou. */
export function notifyNewSession(sessionId: string) {
  later(async () => {
    const s = await db.gameSession.findUnique({
      where: { id: sessionId },
      include: { group: { include: { members: { select: { userId: true } } } }, createdBy: { select: { name: true } } },
    });
    if (!s) return null;
    return {
      to: s.group.members.map((m) => m.userId).filter((id) => id !== s.createdById),
      payload: {
        title: `🏐 Vôlei novo no ${s.group.name}`,
        body: `${s.createdBy.name.split(" ")[0]} marcou ${s.title} — ${formatDateTime(s.startsAt)}. Entre até ${formatDateTime(s.signupDeadline)}.`,
        url: eventUrl(s.id),
        tag: `novo-${s.id}`,
      },
    };
  });
}

/** O prazo passou e o valor congelou: avisa quem está confirmado na lista. */
export function notifyPriceClosed(sessionId: string) {
  later(async () => {
    const s = await db.gameSession.findUnique({ where: { id: sessionId }, include: { signups: true } });
    if (!s || s.finalPricePerPersonCents == null || s.status === "CANCELED") return null;
    const { confirmed } = splitQueue(s.signups, s.capacity);
    return {
      to: confirmed.filter((c) => c.paymentStatus === "UNPAID").map((c) => c.userId),
      payload: {
        title: `💰 Valor fechado: ${formatBRL(s.finalPricePerPersonCents)}`,
        body: `${s.title} (${formatDateTime(s.startsAt)}). Pague e toque em “Paguei” no app.`,
        url: eventUrl(s.id),
        tag: `valor-${s.id}`,
      },
    };
  });
}

/** Quem estava na espera e entrou na lista porque abriu vaga. */
export function notifyPromoted(sessionId: string, userIds: string[]) {
  if (userIds.length === 0) return;
  later(async () => {
    const s = await db.gameSession.findUnique({ where: { id: sessionId } });
    if (!s) return null;
    return {
      to: userIds,
      payload: {
        title: "🎉 Abriu vaga — você está dentro!",
        body: `Você saiu da lista de espera do ${s.title} (${formatDateTime(s.startsAt)}).`,
        url: eventUrl(s.id),
        tag: `vaga-${s.id}`,
      },
    };
  });
}

export function notifyRemoved(sessionId: string, userId: string) {
  later(async () => {
    const s = await db.gameSession.findUnique({ where: { id: sessionId } });
    if (!s) return null;
    return {
      to: [userId],
      payload: {
        title: "Você foi removido(a) da lista",
        body: `${s.title} (${formatDateTime(s.startsAt)}). Se for engano, fale com quem organiza.`,
        url: eventUrl(s.id),
      },
    };
  });
}

export function notifyPayment(sessionId: string, userId: string, confirmed: boolean) {
  later(async () => {
    const s = await db.gameSession.findUnique({ where: { id: sessionId } });
    if (!s) return null;
    return {
      to: [userId],
      payload: confirmed
        ? { title: "✅ Pagamento confirmado", body: `${s.title} — está tudo certo, até o jogo!`, url: eventUrl(s.id), tag: `pag-${s.id}` }
        : {
            title: "Pagamento não confirmado",
            body: `${s.title}: a organização não encontrou seu pagamento. Confira e marque de novo.`,
            url: eventUrl(s.id),
            tag: `pag-${s.id}`,
          },
    };
  });
}

/** Alguém tocou em "Paguei": avisa quem organiza para conferir. */
export function notifyPaidMarked(sessionId: string, payerId: string) {
  later(async () => {
    const s = await db.gameSession.findUnique({
      where: { id: sessionId },
      include: { managers: { select: { userId: true } } },
    });
    const payer = await db.user.findUnique({ where: { id: payerId }, select: { name: true } });
    if (!s || !payer) return null;
    return {
      to: [s.createdById, ...s.managers.map((m) => m.userId)].filter((id) => id !== payerId),
      payload: {
        title: "💸 Pagamento para conferir",
        body: `${payer.name} marcou “paguei” no ${s.title}.`,
        url: eventUrl(s.id),
      },
    };
  });
}

export function notifyManagerAdded(sessionId: string, userId: string) {
  later(async () => {
    const s = await db.gameSession.findUnique({ where: { id: sessionId }, include: { createdBy: { select: { name: true } } } });
    if (!s) return null;
    return {
      to: [userId],
      payload: {
        title: "Você agora organiza um vôlei",
        body: `${s.createdBy.name.split(" ")[0]} te tornou admin do ${s.title} (${formatDateTime(s.startsAt)}).`,
        url: eventUrl(s.id),
      },
    };
  });
}

/** Confirmados atuais (para descobrir quem saiu da espera depois de uma saída). */
export async function confirmedUserIds(sessionId: string) {
  const s = await db.gameSession.findUnique({ where: { id: sessionId }, include: { signups: true } });
  if (!s) return new Set<string>();
  return new Set(splitQueue(s.signups, s.capacity).confirmed.map((c) => c.userId));
}

/** Compara antes/depois e avisa quem entrou na lista. */
export async function notifyPromotedSince(sessionId: string, before: Set<string>, left: string) {
  const now = await confirmedUserIds(sessionId);
  notifyPromoted(
    sessionId,
    [...now].filter((id) => !before.has(id) && id !== left),
  );
}
