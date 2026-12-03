import { db } from "@/lib/db";
import { amountToSplit, sessionPricePerPerson } from "@/lib/pricing";
import { splitQueue } from "@/lib/queue";

export type CashEntry = {
  sessionId: string;
  title: string;
  startsAt: Date;
  /** Sobra que entrou no caixa: pagos × valor congelado − o que havia para dividir. */
  inCents: number;
  /** Quanto do caixa este vôlei usou para abater a quadra. */
  outCents: number;
};

/**
 * Caixa do grupo, calculado a partir dos vôleis (nada é lançado à mão):
 * entra a sobra dos pagamentos confirmados depois do prazo (quem entrou atrasado
 * paga o valor congelado) e sai o que cada vôlei usou para abater a quadra.
 * Vôleis cancelados não contam. `excludeSessionId` tira um vôlei da conta (ao editá-lo).
 */
export async function groupCash(groupId: string, excludeSessionId?: string) {
  const sessions = await db.gameSession.findMany({
    where: { groupId, status: { not: "CANCELED" }, ...(excludeSessionId ? { id: { not: excludeSessionId } } : {}) },
    orderBy: { startsAt: "desc" },
    include: { signups: { select: { sortKey: true, createdAt: true, paymentStatus: true } } },
  });

  const entries: CashEntry[] = [];
  for (const s of sessions) {
    const { price, frozen } = sessionPricePerPerson(s, s.signups);
    let inCents = 0;
    if (frozen && price != null) {
      const { confirmed } = splitQueue(s.signups, s.capacity);
      const paid = confirmed.filter((c) => c.paymentStatus === "CONFIRMED").length;
      inCents = Math.max(0, paid * price - amountToSplit(s));
    }
    if (inCents > 0 || s.cashUsedCents > 0) {
      entries.push({ sessionId: s.id, title: s.title, startsAt: s.startsAt, inCents, outCents: s.cashUsedCents });
    }
  }
  const balance = entries.reduce((sum, e) => sum + e.inCents - e.outCents, 0);
  return { balance, entries };
}
