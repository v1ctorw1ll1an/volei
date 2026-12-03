"use server";

import { revalidatePath } from "next/cache";
import { type ActionResult, toActionError, UserError } from "@/lib/action-result";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";

const TYPES = new Set(["image/webp", "image/jpeg", "image/png"]);
const MAX_BYTES = 512 * 1024;

/** Assinaturas dos formatos aceitos: não confia só no tipo que o navegador informou. */
function looksLikeImage(b: Uint8Array, type: string) {
  if (type === "image/png") return b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
  if (type === "image/jpeg") return b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
  return String.fromCharCode(...b.slice(0, 4)) === "RIFF" && String.fromCharCode(...b.slice(8, 12)) === "WEBP";
}

/** Recebe a foto já recortada e reduzida no aparelho (components/avatar-upload.tsx). */
export async function uploadAvatar(formData: FormData): Promise<ActionResult> {
  try {
    const me = await requireAuth();
    const file = formData.get("avatar");
    if (!(file instanceof File) || file.size === 0) throw new UserError("Escolha uma foto.");
    if (!TYPES.has(file.type)) throw new UserError("Use uma foto JPG, PNG ou WebP.");
    if (file.size > MAX_BYTES) throw new UserError("Foto grande demais.");
    const data = new Uint8Array(await file.arrayBuffer());
    if (!looksLikeImage(data, file.type)) throw new UserError("Esse arquivo não parece uma foto.");

    await db.$transaction([
      db.userAvatar.upsert({
        where: { userId: me.id },
        create: { userId: me.id, data, mimeType: file.type },
        update: { data, mimeType: file.type },
      }),
      db.user.update({ where: { id: me.id }, data: { avatarUpdatedAt: new Date() } }),
    ]);
    revalidatePath("/", "layout");
    return { message: "Foto atualizada." };
  } catch (e) {
    return toActionError(e);
  }
}

export async function removeAvatar(): Promise<ActionResult> {
  try {
    const me = await requireAuth();
    await db.$transaction([
      db.userAvatar.deleteMany({ where: { userId: me.id } }),
      db.user.update({ where: { id: me.id }, data: { avatarUpdatedAt: null } }),
    ]);
    revalidatePath("/", "layout");
    return { message: "Foto removida." };
  } catch (e) {
    return toActionError(e);
  }
}
