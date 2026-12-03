"use client";

import { useEffect, useId, useRef, useState } from "react";

// Datas no fuso do clube como texto "YYYY-MM-DDTHH:MM" (o mesmo formato do antigo
// <input type="datetime-local">, que o servidor já entende). As contas são feitas
// tratando esse relógio como UTC, para não depender do fuso do navegador.

const OFFSET_MS = 3 * 60 * 60 * 1000; // São Paulo, -03:00
const HOUR = 60 * 60 * 1000;
const WEEK_LETTERS = ["D", "S", "T", "Q", "Q", "S", "S"];
const QUICK_TIMES = ["07:00", "09:00", "18:00", "19:00", "20:00", "21:00"];
const HOURS = Array.from({ length: 24 }, (_, h) => String(h).padStart(2, "0"));
const MINUTES = Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, "0"));

const toMs = (v: string) => Date.parse(`${v}:00Z`);
const fromMs = (ms: number) => new Date(ms).toISOString().slice(0, 16);
const nowLocal = () => fromMs(Date.now() - OFFSET_MS);
const pad = (n: number) => String(n).padStart(2, "0");

const fmt = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC", ...opts });
const longDate = fmt({ weekday: "long", day: "numeric", month: "long" });
const monthTitle = fmt({ month: "long", year: "numeric" });

/** "em 3 dias", "amanhã", "há 2 horas"… */
function relative(value: string) {
  const diff = toMs(value) - toMs(nowLocal());
  const days = Math.round((toMs(value.slice(0, 10) + "T00:00") - toMs(nowLocal().slice(0, 10) + "T00:00")) / (24 * HOUR));
  if (Math.abs(diff) < HOUR) return diff >= 0 ? "em menos de 1 hora" : "agora há pouco";
  if (days === 0) return diff > 0 ? `hoje, em ${Math.round(diff / HOUR)}h` : "hoje, já passou";
  if (days === 1) return "amanhã";
  if (days === -1) return "ontem";
  return days > 0 ? `em ${days} dias` : `há ${-days} dias`;
}

function Calendar({
  value,
  onPick,
  min,
  max,
}: {
  value: string;
  onPick: (date: string) => void;
  min?: string;
  max?: string;
}) {
  const [month, setMonth] = useState(value.slice(0, 7)); // "YYYY-MM"
  const [y, m] = month.split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const today = nowLocal().slice(0, 10);
  const selected = value.slice(0, 10);
  const shift = (delta: number) => {
    const d = new Date(Date.UTC(y, m - 1 + delta, 1));
    setMonth(`${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`);
  };
  const cells: (string | null)[] = [
    ...Array.from({ length: first.getUTCDay() }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => `${month}-${pad(i + 1)}`),
  ];

  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <button type="button" className="btn btn-ghost btn-sm btn-square" onClick={() => shift(-1)} aria-label="Mês anterior">
          ‹
        </button>
        <span className="font-semibold capitalize">{monthTitle.format(first)}</span>
        <button type="button" className="btn btn-ghost btn-sm btn-square" onClick={() => shift(1)} aria-label="Próximo mês">
          ›
        </button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center">
        {WEEK_LETTERS.map((l, i) => (
          <span key={i} className="text-xs font-medium text-base-content/50 py-1">{l}</span>
        ))}
        {cells.map((day, i) => {
          if (!day) return <span key={i} />;
          const disabled = (min && day < min.slice(0, 10)) || (max && day > max.slice(0, 10));
          const isSelected = day === selected;
          const isToday = day === today;
          return (
            <button
              key={day}
              type="button"
              disabled={!!disabled}
              onClick={() => onPick(day)}
              className={[
                "h-9 rounded-field text-sm tabular-nums transition-colors",
                isSelected
                  ? "bg-primary text-primary-content font-semibold"
                  : "hover:bg-base-200",
                !isSelected && isToday ? "ring-1 ring-primary text-primary font-semibold" : "",
                disabled ? "opacity-30 pointer-events-none" : "",
              ].join(" ")}
              aria-pressed={isSelected}
              aria-label={longDate.format(new Date(`${day}T12:00Z`))}
            >
              {Number(day.slice(8))}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Escolha de horário: atalhos comuns + hora/minuto. Valor "HH:MM". */
export function TimeChooser({ value, onChange }: { value: string; onChange: (time: string) => void }) {
  const [h, mi] = (value || "19:00").split(":");
  const minutes = MINUTES.includes(mi) ? MINUTES : [...MINUTES, mi].sort();
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-1">
        {QUICK_TIMES.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => onChange(t)}
            className={`btn btn-xs ${t === value ? "btn-primary" : "btn-ghost bg-base-200"}`}
          >
            {t}
          </button>
        ))}
      </div>
      <div className="flex items-center gap-1">
        <select
          className="select select-sm w-20"
          value={h}
          onChange={(e) => onChange(`${e.target.value}:${mi}`)}
          aria-label="Hora"
        >
          {HOURS.map((x) => <option key={x} value={x}>{x}</option>)}
        </select>
        <span className="font-semibold">:</span>
        <select
          className="select select-sm w-20"
          value={mi}
          onChange={(e) => onChange(`${h}:${e.target.value}`)}
          aria-label="Minuto"
        >
          {minutes.map((x) => <option key={x} value={x}>{x}</option>)}
        </select>
      </div>
    </div>
  );
}

type Preset = { label: string; value: string };

/** Campo de data e hora: botão com a data por extenso que abre calendário + horário. */
export function DateTimeField({
  name,
  label,
  value,
  onChange,
  min,
  max,
  presets,
  hint,
  error,
}: {
  name: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  min?: string;
  max?: string;
  presets?: Preset[];
  hint?: React.ReactNode;
  error?: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const date = new Date(`${value}:00Z`);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="fieldset" ref={ref}>
      <span className="fieldset-legend">{label}</span>
      <input type="hidden" name={name} value={value} />
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={panelId}
        className={`input w-full min-w-0 h-auto py-2 justify-between text-left whitespace-normal cursor-pointer ${open ? "input-primary" : ""} ${error ? "input-error" : ""}`}
      >
        <span className="flex items-center gap-3 min-w-0">
          <span className="flex flex-col items-center justify-center rounded-field bg-primary/10 text-primary w-11 h-11 shrink-0 leading-none">
            <span className="text-[0.6rem] uppercase font-semibold">{fmt({ month: "short" }).format(date).replace(".", "")}</span>
            <span className="text-lg font-bold">{date.getUTCDate()}</span>
          </span>
          <span className="flex flex-col min-w-0 flex-1">
            <span className="font-medium first-letter:uppercase leading-snug">
              {longDate.format(date)} · {value.slice(11)}
            </span>
            <span className="text-xs text-base-content/60" suppressHydrationWarning>
              {relative(value)}
            </span>
          </span>
        </span>
        <span aria-hidden className={`transition-transform ${open ? "rotate-180" : ""}`}>▾</span>
      </button>

      {open && (
        <div id={panelId} className="mt-2 rounded-box border border-base-300 bg-base-100 p-3 shadow-lg flex flex-col gap-4">
          {presets && presets.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {presets.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => onChange(p.value)}
                  className={`btn btn-xs ${p.value === value ? "btn-primary" : "btn-outline"}`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
            <Calendar value={value} min={min} max={max} onPick={(d) => onChange(`${d}T${value.slice(11)}`)} />
            <div className="flex flex-col gap-2 sm:border-l sm:border-base-300 sm:pl-4">
              <span className="text-xs font-medium text-base-content/60">Horário</span>
              <TimeChooser value={value.slice(11)} onChange={(t) => onChange(`${value.slice(0, 10)}T${t}`)} />
            </div>
          </div>
          <button type="button" className="btn btn-primary btn-sm self-end" onClick={() => setOpen(false)}>
            Pronto
          </button>
        </div>
      )}
      {error ? <span className="label text-error whitespace-normal">{error}</span> : hint && (
        <span className="label whitespace-normal">
          <span>{hint}</span>
        </span>
      )}
    </div>
  );
}

/**
 * Data do jogo + prazo para entrar na lista. Se o jogo muda de data, o prazo
 * acompanha mantendo a mesma antecedência.
 */
export function ScheduleFields({ startsAt, signupDeadline }: { startsAt: string; signupDeadline: string }) {
  const [game, setGame] = useState(startsAt);
  const [deadline, setDeadline] = useState(signupDeadline);

  const before = (hours: number) => fromMs(toMs(game) - hours * HOUR);
  const presets: Preset[] = [
    { label: "2 dias antes", value: before(48) },
    { label: "1 dia antes", value: before(24) },
    { label: "12h antes", value: before(12) },
    { label: "3h antes", value: before(3) },
    { label: "Na hora do jogo", value: game },
  ];
  const lead = toMs(game) - toMs(deadline);

  return (
    <>
      <div data-tour="data">
        <DateTimeField
          name="startsAt"
          label="Data e hora do jogo"
          value={game}
          min={nowLocal()}
          onChange={(next) => {
            // Mantém a antecedência do prazo quando o jogo muda.
            if (lead >= 0) setDeadline(fromMs(toMs(next) - lead));
            setGame(next);
          }}
        />
      </div>
      <div data-tour="prazo">
        <DateTimeField
          name="signupDeadline"
          label="Prazo para entrar na lista"
          value={deadline}
          max={game}
          onChange={setDeadline}
          presets={presets}
          error={lead < 0 ? "O prazo precisa ser antes (ou na hora) do jogo." : undefined}
          hint="Ao final deste prazo, o valor da quadra é dividido entre quem está na lista e não muda mais. Quem entrar depois paga esse mesmo valor, e a sobra vai para o caixa do grupo."
        />
      </div>
    </>
  );
}

const WEEKDAY_SHORT = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

/**
 * Dia da semana + horário de um modelo (os dois opcionais). Envia `weekday`
 * ("" ou 0–6) e `time` ("" ou "HH:MM"), como os campos antigos.
 */
export function WeeklyScheduleFields({ weekday, time }: { weekday: number | null; time: string | null }) {
  const [day, setDay] = useState<number | null>(weekday);
  const [hour, setHour] = useState<string | null>(time);

  return (
    <>
      <div className="fieldset">
        <span className="fieldset-legend">Dia da semana</span>
        <input type="hidden" name="weekday" value={day ?? ""} />
        <div className="grid grid-cols-7 gap-1">
          {WEEKDAY_SHORT.map((d, i) => (
            <button
              key={d}
              type="button"
              onClick={() => setDay(day === i ? null : i)}
              aria-pressed={day === i}
              className={`btn btn-sm px-0 ${day === i ? "btn-primary" : "btn-ghost bg-base-200"}`}
            >
              {d}
            </button>
          ))}
        </div>
        <span className="label whitespace-normal">
          {day == null ? "Sem dia fixo — toque num dia para escolher." : "Toque de novo no dia para tirar."}
        </span>
      </div>
      <div className="fieldset">
        <span className="fieldset-legend">Horário</span>
        <input type="hidden" name="time" value={hour ?? ""} />
        {hour == null ? (
          <button type="button" className="btn btn-sm btn-outline self-start" onClick={() => setHour("19:00")}>
            + Definir horário
          </button>
        ) : (
          <div className="flex flex-col gap-2">
            <TimeChooser value={hour} onChange={setHour} />
            <button type="button" className="btn btn-ghost btn-xs self-start" onClick={() => setHour(null)}>
              Sem horário fixo
            </button>
          </div>
        )}
      </div>
    </>
  );
}
