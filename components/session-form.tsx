import { ActionForm, SubmitButton } from "@/components/action-form";
import { ScheduleFields } from "@/components/date-time-picker";
import { saveSession } from "@/lib/actions/sessions";
import { centsToInput, formatBRL, toLocalInput } from "@/lib/format";

export type SessionFormValues = {
  id?: string;
  templateId?: string | null;
  groupId?: string;
  title: string;
  location: string;
  startsAt: Date;
  signupDeadline: Date;
  capacity: number | null;
  courtPriceCents: number | null;
  cashUsedCents: number;
  notes: string;
};

/** Prazo padrão para entrar na lista: um dia antes do jogo (ou o horário do jogo, se já está perto). */
export function defaultDeadline(startsAt: Date, now = new Date()) {
  const dayBefore = new Date(startsAt.getTime() - 24 * 60 * 60 * 1000);
  return dayBefore > now ? dayBefore : startsAt;
}

export function SessionForm({
  values,
  submitLabel,
  cashAvailableCents,
}: {
  values: SessionFormValues;
  submitLabel: string;
  /** Saldo do caixa do grupo disponível para este vôlei. */
  cashAvailableCents?: number;
}) {
  return (
    <ActionForm
      action={saveSession}
      hidden={{
        id: values.id ?? "",
        templateId: values.templateId ?? "",
        groupId: values.groupId ?? "",
      }}
      className="flex flex-col gap-4"
    >
      <label className="fieldset" data-tour="titulo">
        <span className="fieldset-legend">Nome do vôlei</span>
        <input name="title" required defaultValue={values.title} className="input w-full" placeholder="Vôlei de quinta" />
      </label>
      <label className="fieldset" data-tour="local">
        <span className="fieldset-legend">Local</span>
        <input name="location" required defaultValue={values.location} className="input w-full" placeholder="Quadra do clube" />
      </label>
      <ScheduleFields startsAt={toLocalInput(values.startsAt)} signupDeadline={toLocalInput(values.signupDeadline)} />
      <div className="grid grid-cols-2 gap-3">
        <label className="fieldset" data-tour="vagas">
          <span className="fieldset-legend">Vagas</span>
          <input
            name="capacity"
            type="number"
            min={1}
            max={200}
            defaultValue={values.capacity ?? ""}
            className="input w-full"
            placeholder="Sem limite"
          />
        </label>
        <label className="fieldset" data-tour="valor">
          <span className="fieldset-legend">Valor da quadra (R$)</span>
          <input
            name="courtPrice"
            inputMode="decimal"
            required
            defaultValue={values.courtPriceCents != null ? centsToInput(values.courtPriceCents) : ""}
            className="input w-full"
            placeholder="120,00"
          />
        </label>
      </div>
      {(cashAvailableCents ?? 0) > 0 || values.cashUsedCents > 0 ? (
        <label className="fieldset">
          <span className="fieldset-legend">Usar do caixa do grupo (R$)</span>
          <input
            name="cashUsed"
            inputMode="decimal"
            defaultValue={values.cashUsedCents > 0 ? centsToInput(values.cashUsedCents) : ""}
            className="input w-full"
            placeholder="0,00"
          />
          <span className="label whitespace-normal">
            Abate do valor da quadra antes de dividir.
            {cashAvailableCents != null && <> Disponível: {formatBRL(Math.max(0, cashAvailableCents))}.</>}
          </span>
        </label>
      ) : (
        <input type="hidden" name="cashUsed" value="" />
      )}
      <label className="fieldset" data-tour="observacoes">
        <span className="fieldset-legend">Observações</span>
        <textarea name="notes" defaultValue={values.notes} className="textarea w-full" rows={3} placeholder="Chave PIX, o que levar…" />
      </label>
      <div data-tour="criar" className="flex flex-col">
        <SubmitButton className="btn btn-primary">{submitLabel}</SubmitButton>
      </div>
    </ActionForm>
  );
}
