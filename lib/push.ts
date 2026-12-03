import { sendNotification, setVapidDetails } from "web-push";
import { db } from "@/lib/db";

export type PushPayload = {
  title: string;
  body: string;
  /** Caminho aberto ao tocar na notificação, ex.: "/eventos/abc". */
  url?: string;
  /** Notificações com a mesma tag substituem a anterior no aparelho. */
  tag?: string;
};

const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
const privateKey = process.env.VAPID_PRIVATE_KEY;
export const pushEnabled = Boolean(publicKey && privateKey);

if (pushEnabled) {
  setVapidDetails(process.env.VAPID_SUBJECT || "mailto:admin@example.com", publicKey!, privateKey!);
}

/**
 * Envia para todos os aparelhos das pessoas. Sem as chaves VAPID não faz nada.
 * Nunca lança: uma notificação que falha não pode quebrar a ação de quem a disparou.
 * Inscrições que o navegador já descartou (404/410) são apagadas.
 */
export async function notifyUsers(userIds: string[], payload: PushPayload) {
  if (!pushEnabled || userIds.length === 0) return;
  try {
    const subs = await db.pushSubscription.findMany({ where: { userId: { in: [...new Set(userIds)] } } });
    const body = JSON.stringify(payload);
    const gone: string[] = [];
    await Promise.all(
      subs.map((s) =>
        sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, body, { TTL: 60 * 60 * 24 })
          .catch((e: { statusCode?: number }) => {
            if (e.statusCode === 404 || e.statusCode === 410) gone.push(s.id);
            else console.error("push falhou", e.statusCode ?? e);
          }),
      ),
    );
    if (gone.length) await db.pushSubscription.deleteMany({ where: { id: { in: gone } } });
  } catch (e) {
    console.error("push falhou", e);
  }
}
