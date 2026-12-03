import { db } from "@/lib/db";
import { notifyPriceClosed } from "@/lib/notify";
import { deadlinePassed, priceAtDeadline } from "@/lib/pricing";

/**
 * Grava o valor congelado quando o prazo passa. Não há agendador: roda na primeira
 * visita/ação depois do prazo, contando só quem entrou até o prazo.
 * Com `recompute` (edição do vôlei), recalcula mesmo se já estava gravado.
 */
export async function syncFrozenPrice(sessionId: string, { recompute = false } = {}) {
  const session = await db.gameSession.findUnique({
    where: { id: sessionId },
    include: { signups: { select: { sortKey: true, createdAt: true } } },
  });
  if (!session) return;

  if (!deadlinePassed(session)) {
    // Prazo adiado para o futuro: volta a ser estimativa.
    if (session.finalPricePerPersonCents != null) {
      await db.gameSession.update({ where: { id: sessionId }, data: { finalPricePerPersonCents: null } });
    }
    return;
  }
  if (session.finalPricePerPersonCents != null && !recompute) return;

  const { price } = priceAtDeadline(session, session.signups);
  const { count } = await db.gameSession.updateMany({
    // Sem `recompute`, só grava se ninguém gravou antes (duas visitas ao mesmo tempo).
    where: recompute ? { id: sessionId } : { id: sessionId, finalPricePerPersonCents: null },
    data: { finalPricePerPersonCents: price },
  });
  // Avisa só quando o valor fecha pela primeira vez (não a cada edição): "o valor fechou, pode pagar".
  // Prazos vencidos há mais de um dia (vôleis antigos) não geram aviso.
  const recent = Date.now() - session.signupDeadline.getTime() < 24 * 60 * 60 * 1000;
  if (count > 0 && session.finalPricePerPersonCents == null && price != null && recent) notifyPriceClosed(sessionId);
}
