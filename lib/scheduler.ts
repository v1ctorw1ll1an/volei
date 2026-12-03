import { db } from "@/lib/db";
import { syncFrozenPrice } from "@/lib/freeze";
import { formatBRL, TIME_ZONE } from "@/lib/format";
import { notifyUsers } from "@/lib/push";
import { splitQueue } from "@/lib/queue";

// Tarefas rodadas pelo agendador da Vercel (a cada 15 minutos). Podem rodar mais de uma
// vez para o mesmo horário: cada passo só age uma vez por vôlei (marcações no banco).

const HOUR = 60 * 60 * 1000;
const spDate = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE }).format(d); // YYYY-MM-DD
const spHour = (d: Date) => Number(new Intl.DateTimeFormat("en-GB", { timeZone: TIME_ZONE, hour: "2-digit", hourCycle: "h23" }).format(d));
const spTime = (d: Date) => new Intl.DateTimeFormat("pt-BR", { timeZone: TIME_ZONE, hour: "2-digit", minute: "2-digit" }).format(d);

/** Prazo que acabou de vencer: congela o valor (e o aviso "valor fechado" sai junto). */
async function closeDeadlines(now: Date) {
  const due = await db.gameSession.findMany({
    where: {
      finalPricePerPersonCents: null,
      status: { not: "CANCELED" },
      signupDeadline: { lte: now, gte: new Date(now.getTime() - 24 * HOUR) },
    },
    select: { id: true },
  });
  for (const s of due) await syncFrozenPrice(s.id);
  return due.length;
}

/**
 * "Hoje tem vôlei": no dia do jogo, a partir das 7h (ou até 2h antes, para jogos bem cedo),
 * avisa uma vez quem está confirmado — lembrando o valor a quem ainda não pagou.
 */
async function remindGameDay(now: Date) {
  const candidates = await db.gameSession.findMany({
    where: {
      status: { not: "CANCELED" },
      dayReminderSentAt: null,
      startsAt: { gt: now, lte: new Date(now.getTime() + 18 * HOUR) },
    },
    include: { signups: true },
  });
  let sent = 0;
  for (const s of candidates) {
    const sameDay = spDate(s.startsAt) === spDate(now);
    const timeToGo = s.startsAt.getTime() - now.getTime();
    if (!sameDay || (spHour(now) < 7 && timeToGo > 2 * HOUR)) continue;

    // Marca antes de enviar: se duas execuções coincidirem, só uma avisa.
    const { count } = await db.gameSession.updateMany({
      where: { id: s.id, dayReminderSentAt: null },
      data: { dayReminderSentAt: now },
    });
    if (count === 0) continue;

    const { confirmed } = splitQueue(s.signups, s.capacity);
    const price = s.finalPricePerPersonCents;
    const unpaid = confirmed.filter((c) => c.paymentStatus === "UNPAID").map((c) => c.userId);
    const others = confirmed.filter((c) => c.paymentStatus !== "UNPAID").map((c) => c.userId);
    const base = { title: "🏐 Hoje tem vôlei!", url: `/eventos/${s.id}`, tag: `dia-${s.id}` };
    const when = `${s.title} às ${spTime(s.startsAt)} — ${s.location}.`;

    await notifyUsers(others, { ...base, body: when });
    await notifyUsers(unpaid, {
      ...base,
      body: price != null ? `${when} Falta pagar ${formatBRL(price)}: toque em “Paguei” depois do PIX.` : when,
    });
    sent++;
  }
  return sent;
}

export async function runScheduledJobs(now = new Date()) {
  const closed = await closeDeadlines(now);
  const reminded = await remindGameDay(now);
  return { closed, reminded };
}
