import { db } from "@/lib/db";

// Foto de perfil. Só para quem está logado (o proxy exige a sessão).
// A URL leva ?v=<data da foto>, então cada versão pode ficar em cache para sempre.
export async function GET(_request: Request, ctx: RouteContext<"/api/avatar/[userId]">) {
  const { userId } = await ctx.params;
  const avatar = await db.userAvatar.findUnique({ where: { userId } });
  if (!avatar) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(avatar.data), {
    headers: {
      "Content-Type": avatar.mimeType,
      "Cache-Control": "private, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
