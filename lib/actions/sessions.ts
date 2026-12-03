"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireManager, requireMember, requireOwner } from "@/lib/auth";
import { type ActionResult, toActionError, UserError } from "@/lib/action-result";
import { capacitySchema, fields, priceSchema } from "@/lib/schemas";
import { formatBRL, parseLocalInput } from "@/lib/format";
import { groupCash } from "@/lib/cash";
import { syncFrozenPrice } from "@/lib/freeze";
import { confirmedUserIds, notifyManagerAdded, notifyNewSession, notifyPromotedSince } from "@/lib/notify";

// Vôleis: qualquer membro do grupo organiza; quem criou e os admins do vôlei alteram.

const localDate = (message: string) =>
  z
    .string()
    .transform((s) => parseLocalInput(s))
    .pipe(z.date({ message }));

const sessionSchema = z
  .object({
    title: z.string().trim().min(1, "Dê um nome ao vôlei.").max(80),
    location: z.string().trim().min(1, "Informe o local.").max(120),
    startsAt: localDate("Informe data e hora do jogo."),
    signupDeadline: localDate("Informe até quando dá para entrar na lista."),
    capacity: capacitySchema,
    courtPrice: priceSchema,
    cashUsed: z
      .string()
      .transform((s) => (s.trim() === "" ? "0" : s))
      .pipe(priceSchema),
    notes: z.string().trim().max(500),
    templateId: z.string().transform((s) => s || null),
    groupId: z.string(),
  })
  .refine((v) => v.signupDeadline.getTime() <= v.startsAt.getTime(), {
    message: "O prazo para entrar precisa ser antes (ou na hora) do jogo.",
  })
  .refine((v) => v.cashUsed <= v.courtPrice, {
    message: "O valor usado do caixa não pode passar do valor da quadra.",
  });

const FIELDS = [
  "title",
  "location",
  "startsAt",
  "signupDeadline",
  "capacity",
  "courtPrice",
  "cashUsed",
  "notes",
  "templateId",
  "groupId",
] as const;

async function checkCash(groupId: string, cashUsed: number, sessionId?: string) {
  if (cashUsed === 0) return;
  const { balance } = await groupCash(groupId, sessionId);
  if (cashUsed > balance) {
    throw new UserError(`O caixa do grupo tem ${formatBRL(Math.max(0, balance))} disponível.`);
  }
}

export async function saveSession(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  let id = String(formData.get("id") ?? "");
  try {
    const { courtPrice, cashUsed, templateId, groupId, ...rest } = sessionSchema.parse(fields(formData, FIELDS));
    const data = { ...rest, courtPriceCents: courtPrice, cashUsedCents: cashUsed };
    if (id) {
      const { event } = await requireManager(id);
      if (cashUsed !== event.cashUsedCents) await checkCash(event.groupId, cashUsed, id);
      const before = await confirmedUserIds(id);
      await db.gameSession.update({ where: { id }, data });
      // Mais vagas podem tirar gente da lista de espera.
      await notifyPromotedSince(id, before, "");
      // Mudou prazo, valor ou vagas: o valor congelado acompanha.
      await syncFrozenPrice(id, { recompute: true });
    } else {
      if (!groupId) throw new UserError("Escolha o grupo.");
      const { user: me } = await requireMember(groupId);
      await checkCash(groupId, cashUsed);
      // Só guarda o modelo de origem se ele for da própria pessoa.
      const template = templateId
        ? await db.sessionTemplate.findFirst({ where: { id: templateId, ownerId: me.id } })
        : null;
      // Quem organiza já entra na lista.
      const session = await db.gameSession.create({
        data: {
          ...data,
          groupId,
          templateId: template?.id ?? null,
          createdById: me.id,
          signups: { create: { userId: me.id } },
        },
      });
      id = session.id;
      notifyNewSession(id);
    }
    revalidatePath("/", "layout");
  } catch (e) {
    return toActionError(e);
  }
  redirect(`/eventos/${id}`);
}

const statusSchema = z.object({
  id: z.string().min(1),
  status: z.enum(["OPEN", "CLOSED", "CANCELED"]),
});

/** Encerrar inscrições / reabrir / cancelar. O valor por pessoa segue o prazo, não o status. */
export async function setSessionStatus(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  try {
    const { id, status } = statusSchema.parse(fields(formData, ["id", "status"]));
    await requireManager(id);
    await syncFrozenPrice(id);
    await db.gameSession.update({ where: { id }, data: { status } });
    revalidatePath("/", "layout");
    const labels = {
      OPEN: "Inscrições reabertas.",
      CLOSED: "Inscrições encerradas — ninguém mais entra.",
      CANCELED: "Vôlei cancelado.",
    };
    return { message: labels[status] };
  } catch (e) {
    return toActionError(e);
  }
}

export async function deleteSession(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  let groupId: string;
  try {
    const id = z.string().min(1).parse(formData.get("id"));
    const { event } = await requireOwner(id);
    groupId = event.groupId;
    await db.gameSession.delete({ where: { id } });
    revalidatePath("/", "layout");
  } catch (e) {
    return toActionError(e);
  }
  redirect(`/grupos/${groupId}`);
}

// ——— Admins do vôlei (só quem criou escolhe) ———

const managerSchema = z.object({ sessionId: z.string().min(1), userId: z.string().min(1) });

export async function addManager(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  try {
    const { sessionId, userId } = managerSchema.parse(fields(formData, ["sessionId", "userId"]));
    const { event } = await requireOwner(sessionId);
    if (userId === event.createdById) throw new UserError("Quem criou já organiza o vôlei.");
    const member = await db.groupMember.findUnique({
      where: { groupId_userId: { groupId: event.groupId, userId } },
    });
    if (!member) throw new UserError("A pessoa precisa ser do grupo.");
    await db.eventManager.upsert({
      where: { sessionId_userId: { sessionId, userId } },
      update: {},
      create: { sessionId, userId },
    });
    notifyManagerAdded(sessionId, userId);
    revalidatePath("/", "layout");
  } catch (e) {
    return toActionError(e);
  }
}

export async function removeManager(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  try {
    const { sessionId, userId } = managerSchema.parse(fields(formData, ["sessionId", "userId"]));
    await requireOwner(sessionId);
    await db.eventManager.deleteMany({ where: { sessionId, userId } });
    revalidatePath("/", "layout");
  } catch (e) {
    return toActionError(e);
  }
}
