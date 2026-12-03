"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAuth, requireGroupAdmin } from "@/lib/auth";
import { type ActionResult, toActionError, UserError } from "@/lib/action-result";

// Grupos: qualquer pessoa cria; quem tem o link entra; o admin do grupo remove membros.

const id = z.string().min(1);
const groupName = z.string().trim().min(1, "Dê um nome ao grupo.").max(60);

export async function createGroup(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  let groupId: string;
  // Veio de "Organizar vôlei" sem ter grupo: volta para o formulário com o grupo escolhido.
  const organizar = formData.get("organizar") === "1";
  const tutorial = formData.get("tutorial") === "1";
  try {
    const me = await requireAuth();
    const name = groupName.parse(formData.get("name") ?? "");
    const group = await db.group.create({
      data: { name, createdById: me.id, members: { create: { userId: me.id, role: "ADMIN" } } },
    });
    groupId = group.id;
    revalidatePath("/", "layout");
  } catch (e) {
    return toActionError(e);
  }
  redirect(organizar ? `/eventos/novo?grupo=${groupId}${tutorial ? "&tutorial=1" : ""}` : `/grupos/${groupId}`);
}

export async function joinGroup(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  try {
    const me = await requireAuth();
    const groupId = id.parse(formData.get("groupId"));
    const group = await db.group.findUnique({ where: { id: groupId } });
    if (!group) throw new UserError("Grupo não encontrado.");
    await db.groupMember.upsert({
      where: { groupId_userId: { groupId, userId: me.id } },
      update: {},
      create: { groupId, userId: me.id },
    });
    revalidatePath("/", "layout");
    return { message: `Você entrou no ${group.name}.` };
  } catch (e) {
    return toActionError(e);
  }
}

export async function renameGroup(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  try {
    const groupId = id.parse(formData.get("groupId"));
    await requireGroupAdmin(groupId);
    await db.group.update({ where: { id: groupId }, data: { name: groupName.parse(formData.get("name") ?? "") } });
    revalidatePath("/", "layout");
    return { message: "Nome salvo." };
  } catch (e) {
    return toActionError(e);
  }
}

/** Admin do grupo promove/rebaixa um membro (o criador do grupo continua admin). */
export async function setMemberRole(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  try {
    const groupId = id.parse(formData.get("groupId"));
    const userId = id.parse(formData.get("userId"));
    const role = z.enum(["ADMIN", "MEMBER"]).parse(formData.get("role"));
    const { group } = await requireGroupAdmin(groupId);
    if (userId === group.createdById) throw new UserError("Quem criou o grupo continua admin.");
    await db.groupMember.update({ where: { groupId_userId: { groupId, userId } }, data: { role } });
    revalidatePath("/", "layout");
  } catch (e) {
    return toActionError(e);
  }
}

/** Sai do grupo (a própria pessoa) ou é removida por um admin. Inscrições já feitas continuam. */
export async function removeMember(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  let leftSelf = false;
  try {
    const me = await requireAuth();
    const groupId = id.parse(formData.get("groupId"));
    const userId = id.parse(formData.get("userId"));
    const group = await db.group.findUnique({ where: { id: groupId } });
    if (!group) throw new UserError("Grupo não encontrado.");
    if (userId === group.createdById) throw new UserError("Quem criou o grupo não pode sair dele.");
    leftSelf = userId === me.id;
    if (!leftSelf) await requireGroupAdmin(groupId);
    await db.groupMember.deleteMany({ where: { groupId, userId } });
    revalidatePath("/", "layout");
  } catch (e) {
    return toActionError(e);
  }
  if (leftSelf) redirect("/");
}
