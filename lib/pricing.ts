import { splitQueue } from "@/lib/queue";

type Queued = { sortKey: Date; createdAt: Date };

export type PricedSession = {
  courtPriceCents: number;
  cashUsedCents: number;
  capacity: number | null;
  signupDeadline: Date;
  finalPricePerPersonCents: number | null;
};

/** Valor por pessoa em centavos, arredondado para cima. */
export function pricePerPersonCents(totalCents: number, count: number) {
  if (count <= 0) return null;
  return Math.ceil(totalCents / count);
}

/** O que precisa ser dividido: a quadra menos o que veio do caixa do grupo. */
export function amountToSplit(session: Pick<PricedSession, "courtPriceCents" | "cashUsedCents">) {
  return Math.max(0, session.courtPriceCents - session.cashUsedCents);
}

export function deadlinePassed(session: Pick<PricedSession, "signupDeadline">, now = new Date()) {
  return session.signupDeadline.getTime() <= now.getTime();
}

/**
 * Valor congelado no prazo: divide só entre quem entrou até o prazo (dentro das vagas).
 * Quem entra depois paga esse mesmo valor — o sistema não recalcula.
 */
export function priceAtDeadline<T extends Queued>(session: PricedSession, signups: T[]) {
  const before = signups.filter((s) => s.createdAt.getTime() <= session.signupDeadline.getTime());
  const { confirmed } = splitQueue(before, session.capacity);
  return { price: pricePerPersonCents(amountToSplit(session), confirmed.length), count: confirmed.length };
}

/**
 * Valor por pessoa: o congelado (gravado ou calculado, se o prazo já passou)
 * ou a estimativa ao vivo com quem está confirmado agora.
 */
export function sessionPricePerPerson<T extends Queued>(
  session: PricedSession,
  signups: T[],
  now = new Date(),
): { price: number | null; frozen: boolean } {
  if (session.finalPricePerPersonCents != null) {
    return { price: session.finalPricePerPersonCents, frozen: true };
  }
  if (deadlinePassed(session, now)) return { price: priceAtDeadline(session, signups).price, frozen: true };
  const { confirmed } = splitQueue(signups, session.capacity);
  return { price: pricePerPersonCents(amountToSplit(session), confirmed.length), frozen: false };
}
