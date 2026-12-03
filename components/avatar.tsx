/** Foto de perfil, ou as iniciais quando a pessoa ainda não tem foto. */
export function Avatar({
  user,
  size = "size-9",
  className = "",
}: {
  user: { id: string; name: string; avatarUpdatedAt?: Date | null };
  /** Classe de tamanho do Tailwind, ex.: "size-8". */
  size?: string;
  className?: string;
}) {
  const initials = user.name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
  const base = `${size} shrink-0 rounded-full ${className}`;
  if (user.avatarUpdatedAt) {
    return (
      // A foto já vem reduzida (256px) e com cache longo: não precisa do otimizador de imagens.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={`/api/avatar/${user.id}?v=${new Date(user.avatarUpdatedAt).getTime()}`}
        alt=""
        className={`${base} object-cover bg-base-200`}
        loading="lazy"
        decoding="async"
      />
    );
  }
  return (
    <span aria-hidden className={`${base} grid place-items-center bg-primary/15 text-primary font-semibold text-[0.8em] select-none`}>
      {initials}
    </span>
  );
}
