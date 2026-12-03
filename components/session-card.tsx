import Link from "next/link";
import type { PaymentStatus, SessionStatus } from "@/lib/generated/prisma/client";
import { formatBRL, formatDateTime, TIME_ZONE } from "@/lib/format";
import { describeSession, PAYMENT_BADGE, PAYMENT_LABEL, STATUS_BADGE, STATUS_LABEL } from "@/lib/session-view";

type Props = {
  userId: string;
  session: {
    id: string;
    title: string;
    location: string;
    startsAt: Date;
    capacity: number | null;
    courtPriceCents: number;
    cashUsedCents: number;
    signupDeadline: Date;
    finalPricePerPersonCents: number | null;
    status: SessionStatus;
    createdById: string;
    group?: { name: string };
    managers: { userId: string }[];
    signups: { userId: string; sortKey: Date; createdAt: Date; paymentStatus: PaymentStatus }[];
  };
};

export function SessionCard({ session, userId }: Props) {
  const { confirmed, waitlist, price, frozen, mine } = describeSession(session, userId);
  const organizes = session.createdById === userId || session.managers.some((m) => m.userId === userId);
  const tile = (opts: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("pt-BR", { timeZone: TIME_ZONE, ...opts }).format(session.startsAt).replace(".", "");
  const faded = session.status === "CANCELED";
  return (
    <Link
      href={`/eventos/${session.id}`}
      className={`card bg-base-100 border border-base-300/50 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-lg hover:border-primary/30 ${faded ? "opacity-60" : ""}`}
    >
      {/* Celular: data + título em cima e os selos na largura toda embaixo.
          Telas largas: os selos ficam alinhados ao título, ao lado da data. */}
      <div className="card-body p-4 sm:p-6 grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-3 gap-y-3 sm:gap-x-5">
        <div className="flex flex-col items-center justify-center rounded-box bg-primary/10 text-primary w-14 h-16 sm:w-16 sm:h-[4.5rem] shrink-0 leading-none sm:row-span-2">
          <span className="text-[0.65rem] font-semibold uppercase tracking-wide">{tile({ month: "short" })}</span>
          <span className="text-2xl font-bold my-0.5">{tile({ day: "numeric" })}</span>
          <span className="text-[0.65rem] font-medium uppercase">{tile({ hour: "2-digit", minute: "2-digit" })}</span>
        </div>
        <div className="contents">
          <div className="flex items-start justify-between gap-2 min-w-0 self-center sm:self-start">
            <div className="min-w-0">
              <h2 className="font-semibold text-lg leading-snug truncate">{session.title}</h2>
              <p className="text-sm text-base-content/60 truncate">
                <span className="first-letter:uppercase inline-block">{tile({ weekday: "long" })}</span> · {session.location}
                {session.group && <> · {session.group.name}</>}
              </p>
            </div>
            {session.status !== "OPEN" && (
              <span className={`badge badge-sm shrink-0 ${STATUS_BADGE[session.status]}`}>{STATUS_LABEL[session.status]}</span>
            )}
          </div>
          <div className="col-span-2 sm:col-span-1 sm:col-start-2 flex flex-wrap items-center gap-2 text-sm">
            <span className="badge badge-soft">
              {confirmed.length}
              {session.capacity != null && `/${session.capacity}`} confirmados
            </span>
            {waitlist.length > 0 && <span className="badge badge-soft">{waitlist.length} na espera</span>}
            {frozen || organizes ? (
              <span className="badge badge-soft badge-primary">
                {frozen ? "" : "~"}
                {formatBRL(price)} / pessoa
              </span>
            ) : (
              <span className="badge badge-soft">⏳ valor sai no prazo</span>
            )}
            {!frozen && session.status === "OPEN" && (
              <span className="badge badge-ghost">entrar até {formatDateTime(session.signupDeadline)}</span>
            )}
          </div>
          {(mine || organizes) && (
            <div className="col-span-2 sm:col-span-1 sm:col-start-2 flex flex-wrap items-center gap-2 text-sm">
              {organizes && <span className="badge badge-accent badge-soft">Você organiza</span>}
              {!mine ? null : mine.state === "in" ? (
                <>
                  <span className="badge badge-primary">Você está dentro</span>
                  <span className={`badge ${PAYMENT_BADGE[mine.signup.paymentStatus]}`}>
                    {PAYMENT_LABEL[mine.signup.paymentStatus]}
                  </span>
                </>
              ) : (
                <span className="badge badge-secondary">Você é o {mine.position}º na espera</span>
              )}
            </div>
          )}
        </div>
      </div>
    </Link>
  );
}
