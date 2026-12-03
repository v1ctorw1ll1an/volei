"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Avatar } from "@/components/avatar";
import { removeAvatar, uploadAvatar } from "@/lib/actions/avatar";

const SIZE = 256;

/** Recorta o centro em quadrado e reduz para 256px. WebP quando o navegador sabe gerar; senão JPEG. */
async function shrink(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, SIZE, SIZE);
  bitmap.close();
  const encode = (type: string) => new Promise<Blob | null>((r) => canvas.toBlob(r, type, 0.85));
  const webp = await encode("image/webp");
  if (webp?.type === "image/webp") return webp;
  const jpeg = await encode("image/jpeg");
  if (!jpeg) throw new Error("encode");
  return jpeg;
}

export function AvatarUpload({ user }: { user: { id: string; name: string; avatarUpdatedAt: Date | null } }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [status, setStatus] = useState<{ error?: string; message?: string }>();
  const [pending, startTransition] = useTransition();

  function onPick(file: File | undefined) {
    if (!file) return;
    setStatus(undefined);
    startTransition(async () => {
      let blob: Blob;
      try {
        blob = await shrink(file);
      } catch {
        setStatus({ error: "Não deu para abrir essa foto. Tente outra (JPG ou PNG)." });
        return;
      }
      const url = URL.createObjectURL(blob);
      setPreview(url);
      const form = new FormData();
      form.set("avatar", new File([blob], "foto", { type: blob.type }));
      const result = await uploadAvatar(form);
      setStatus(result);
      if (result?.error) setPreview(null);
      else router.refresh();
      URL.revokeObjectURL(url);
    });
    if (input.current) input.current.value = "";
  }

  function onRemove() {
    setStatus(undefined);
    startTransition(async () => {
      const result = await removeAvatar();
      setStatus(result);
      setPreview(null);
      router.refresh();
    });
  }

  const hasPhoto = Boolean(preview || user.avatarUpdatedAt);
  return (
    <div className="flex items-center gap-4 sm:gap-5">
      <button
        type="button"
        onClick={() => input.current?.click()}
        className="relative shrink-0 rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        aria-label="Trocar foto de perfil"
        disabled={pending}
      >
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview} alt="" className="size-20 rounded-full object-cover" />
        ) : (
          <Avatar user={user} size="size-20" className="text-2xl" />
        )}
        <span className="absolute -bottom-0.5 -right-0.5 grid place-items-center size-7 rounded-full bg-base-100 shadow ring-1 ring-base-300 text-sm">
          {pending ? <span className="loading loading-spinner loading-xs" /> : "📷"}
        </span>
      </button>
      <div className="flex min-w-0 flex-col gap-2">
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-sm btn-soft btn-primary" onClick={() => input.current?.click()} disabled={pending}>
            {hasPhoto ? "Trocar foto" : "Adicionar foto"}
          </button>
          {hasPhoto && (
            <button type="button" className="btn btn-sm btn-ghost" onClick={onRemove} disabled={pending}>
              Remover
            </button>
          )}
        </div>
        {status?.error ? (
          <span className="text-sm text-error">{status.error}</span>
        ) : status?.message ? (
          <span className="text-sm text-success">{status.message}</span>
        ) : (
          <span className="text-sm text-base-content/60">Aparece na lista dos vôleis e no grupo.</span>
        )}
      </div>
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => onPick(e.target.files?.[0])}
      />
    </div>
  );
}
