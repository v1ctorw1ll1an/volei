"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAuth, requireManager } from "@/lib/auth";
import { type ActionResult, toActionError, UserError } from "@/lib/action-result";
import { syncFrozenPrice } from "@/lib/freeze";
import {
  confirmedUserIds,
  notifyPaidMarked,
  notifyPayment,
  notifyPromotedSince,
  notifyRemoved,
} from "@/lib/notify";
import { deadlinePassed } from "@/lib/pricing";
import { splitQueue } from "@/lib/queue";

const id = z.string().min(1);

/** Busca o vôlei, gravando antes o valor congelado se o prazo acabou de passar. */
async function getSession(sessionId: string) {
  await syncFrozenPrice(sessionId);
  const session = await db.gameSession.findUnique({ where: { id: sessionId } });
  if (!session) throw new UserError("Vôlei não encontrado.");
  return session;
}

/** Busca a inscrição e garante que quem pede é o organizador daquele evento. */
async function manageSignup(signupId: string) {
  const signup = await db.signup.findUnique({ where: { id: signupId } });
  if (!signup) throw new UserError("Inscrição não encontrada.");
  const { user, event } = await requireManager(signup.sessionId);
  await syncFrozenPrice(signup.sessionId);
  return { signup, user, event };
}

function done(message?: string): ActionResult {
  revalidatePath("/", "layout");
  return message ? { message } : undefined;
}

// ——— Ações do próprio participante ———

export async function joinSession(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  try {
    const me = await requireAuth();
    const session = await getSession(id.parse(formData.get("sessionId")));
    if (session.status !== "OPEN") throw new UserError("As inscrições deste vôlei estão encerradas.");
    // Entrar num vôlei pelo link também coloca a pessoa no grupo.
    await db.$transaction([
      db.groupMember.upsert({
        where: { groupId_userId: { groupId: session.groupId, userId: me.id } },
        update: {},
        create: { groupId: session.groupId, userId: me.id },
      }),
      db.signup.upsert({
        where: { sessionId_userId: { sessionId: session.id, userId: me.id } },
        update: {},
        create: { sessionId: session.id, userId: me.id },
      }),
    ]);
    return done();
  } catch (e) {
    return toActionError(e);
  }
}

export async function leaveSession(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  try {
    const me = await requireAuth();
    const session = await getSession(id.parse(formData.get("sessionId")));
    if (session.status !== "OPEN") throw new UserError("As inscrições foram encerradas. Fale com quem organiza.");
    const signup = await db.signup.findUnique({
      where: { sessionId_userId: { sessionId: session.id, userId: me.id } },
    });
    if (!signup) return done();
    // Depois do prazo o valor já foi dividido contando com a pessoa.
    if (deadlinePassed(session) && signup.createdAt <= session.signupDeadline) {
      throw new UserError("O prazo já passou e o valor foi dividido com você. Fale com quem organiza para sair.");
    }
    if (signup.paymentStatus === "CONFIRMED") {
      throw new UserError("Seu pagamento já foi confirmado. Fale com quem organiza para sair.");
    }
    const before = await confirmedUserIds(session.id);
    await db.signup.delete({ where: { id: signup.id } });
    await notifyPromotedSince(session.id, before, me.id);
    return done();
  } catch (e) {
    return toActionError(e);
  }
}

export async function markPaid(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  try {
    const me = await requireAuth();
    const session = await getSession(id.parse(formData.get("sessionId")));
    if (session.status === "CANCELED") throw new UserError("Este vôlei foi cancelado.");
    if (!deadlinePassed(session)) {
      throw new UserError("O valor por pessoa só fecha no prazo da lista. Pague depois dele.");
    }
    const signups = await db.signup.findMany({ where: { sessionId: session.id } });
    const { confirmed } = splitQueue(signups, session.capacity);
    const mine = confirmed.find((s) => s.userId === me.id);
    if (!mine) throw new UserError("Só quem está confirmado na lista paga.");
    if (mine.paymentStatus !== "UNPAID") return done();
    await db.signup.update({
      where: { id: mine.id },
      data: { paymentStatus: "PENDING", paidMarkedAt: new Date() },
    });
    notifyPaidMarked(session.id, me.id);
    return done();
  } catch (e) {
    return toActionError(e);
  }
}

export async function unmarkPaid(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  try {
    const me = await requireAuth();
    const sessionId = id.parse(formData.get("sessionId"));
    await db.signup.updateMany({
      where: { sessionId, userId: me.id, paymentStatus: "PENDING" },
      data: { paymentStatus: "UNPAID", paidMarkedAt: null },
    });
    return done();
  } catch (e) {
    return toActionError(e);
  }
}

// ——— Ações de quem organiza (quem criou, admins do vôlei ou superadmin) ———

/** Adicionar à mão: qualquer membro do grupo do vôlei. */
export async function addToSession(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  try {
    const sessionId = id.parse(formData.get("sessionId"));
    const userId = id.parse(formData.get("userId"));
    const { event } = await requireManager(sessionId);
    await syncFrozenPrice(sessionId);
    const target = await db.user.findFirst({
      where: { id: userId, active: true, groupMemberships: { some: { groupId: event.groupId } } },
    });
    if (!target) throw new UserError("Pessoa não encontrada no grupo.");
    await db.signup.upsert({
      where: { sessionId_userId: { sessionId, userId } },
      update: {},
      create: { sessionId, userId },
    });
    return done();
  } catch (e) {
    return toActionError(e);
  }
}

/** Remove da lista e guarda no histórico de removidos. A pessoa pode voltar pelo link. */
export async function removeSignup(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  try {
    const { signup, user } = await manageSignup(id.parse(formData.get("signupId")));
    const before = await confirmedUserIds(signup.sessionId);
    await db.$transaction([
      db.signupRemoval.create({
        data: {
          sessionId: signup.sessionId,
          userId: signup.userId,
          removedById: user.id,
          paymentStatus: signup.paymentStatus,
        },
      }),
      db.signup.delete({ where: { id: signup.id } }),
    ]);
    if (signup.userId !== user.id) notifyRemoved(signup.sessionId, signup.userId);
    await notifyPromotedSince(signup.sessionId, before, signup.userId);
    return done();
  } catch (e) {
    return toActionError(e);
  }
}

/** Sobe/desce alguém na fila, redistribuindo os mesmos sortKeys na nova ordem. */
export async function moveSignup(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  try {
    const { signup: target } = await manageSignup(id.parse(formData.get("signupId")));
    const direction = z.enum(["up", "down"]).parse(formData.get("direction"));

    const { ordered } = splitQueue(
      await db.signup.findMany({ where: { sessionId: target.sessionId } }),
      null,
    );
    const from = ordered.findIndex((s) => s.id === target.id);
    const to = direction === "up" ? from - 1 : from + 1;
    if (to < 0 || to >= ordered.length) return done();

    const keys = ordered.map((s) => s.sortKey.getTime());
    for (let i = 1; i < keys.length; i++) keys[i] = Math.max(keys[i], keys[i - 1] + 1);
    const reordered = [...ordered];
    [reordered[from], reordered[to]] = [reordered[to], reordered[from]];

    const before = await confirmedUserIds(target.sessionId);
    await db.$transaction(
      reordered.map((s, i) =>
        db.signup.update({ where: { id: s.id }, data: { sortKey: new Date(keys[i]) } }),
      ),
    );
    await notifyPromotedSince(target.sessionId, before, "");
    return done();
  } catch (e) {
    return toActionError(e);
  }
}

export async function confirmPayment(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  try {
    const { signup, user } = await manageSignup(id.parse(formData.get("signupId")));
    await db.signup.update({
      where: { id: signup.id },
      data: { paymentStatus: "CONFIRMED", confirmedById: user.id, confirmedAt: new Date() },
    });
    if (signup.userId !== user.id) notifyPayment(signup.sessionId, signup.userId, true);
    return done();
  } catch (e) {
    return toActionError(e);
  }
}

export async function rejectPayment(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  try {
    const { signup, user } = await manageSignup(id.parse(formData.get("signupId")));
    await db.signup.update({
      where: { id: signup.id },
      data: { paymentStatus: "UNPAID", paidMarkedAt: null, confirmedById: null, confirmedAt: null },
    });
    if (signup.paymentStatus === "PENDING" && signup.userId !== user.id) {
      notifyPayment(signup.sessionId, signup.userId, false);
    }
    return done();
  } catch (e) {
    return toActionError(e);
  }
}
