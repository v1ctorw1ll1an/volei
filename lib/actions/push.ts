"use server";

import { z } from "zod";
import { db } from "@/lib/db";
import { requireAuth } from "@/lib/auth";
import { notifyUsers } from "@/lib/push";

const subscriptionSchema = z.object({
  endpoint: z.url(),
  keys: z.object({ p256dh: z.string().min(1), auth: z.string().min(1) }),
});

/** Guarda o aparelho para receber notificações (o mesmo aparelho troca de dono se outra pessoa logar). */
export async function savePushSubscription(raw: unknown) {
  const me = await requireAuth();
  const sub = subscriptionSchema.parse(raw);
  await db.pushSubscription.upsert({
    where: { endpoint: sub.endpoint },
    update: { userId: me.id, p256dh: sub.keys.p256dh, auth: sub.keys.auth },
    create: { userId: me.id, endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth },
  });
  return { ok: true };
}

export async function deletePushSubscription(endpoint: string) {
  const me = await requireAuth();
  await db.pushSubscription.deleteMany({ where: { endpoint, userId: me.id } });
  return { ok: true };
}

export async function sendTestPush() {
  const me = await requireAuth();
  await notifyUsers([me.id], {
    title: "Notificações ativadas 🏐",
    body: "Você vai receber avisos dos vôleis por aqui.",
    url: "/",
    tag: "teste",
  });
  return { ok: true };
}
