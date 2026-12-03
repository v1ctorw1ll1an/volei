"use client";

import { useSyncExternalStore } from "react";

type Mode = "system" | "light" | "dark";
const KEY = "volei-theme";

declare global {
  interface Window {
    __applyTheme?: () => void;
  }
}

const listeners = new Set<() => void>();
function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}
function getMode(): Mode {
  const saved = localStorage.getItem(KEY);
  return saved === "light" || saved === "dark" ? saved : "system";
}
function setMode(mode: Mode) {
  if (mode === "system") localStorage.removeItem(KEY);
  else localStorage.setItem(KEY, mode);
  window.__applyTheme?.();
  listeners.forEach((l) => l());
}

const OPTIONS: { mode: Mode; label: string; icon: string }[] = [
  { mode: "system", label: "Automático", icon: "◐" },
  { mode: "light", label: "Claro", icon: "☀" },
  { mode: "dark", label: "Escuro", icon: "☾" },
];

function useMode() {
  return useSyncExternalStore(subscribe, getMode, () => "system" as Mode);
}

/** Botão do cabeçalho (telas largas); no celular o tema fica no menu do perfil. */
export function ThemeToggle({ className = "" }: { className?: string }) {
  const mode = useMode();
  const current = OPTIONS.find((o) => o.mode === mode)!;
  return (
    <div className={`dropdown dropdown-end ${className}`}>
      <div tabIndex={0} role="button" className="btn btn-ghost btn-square" aria-label="Tema">
        <span className="text-xl leading-none">{current.icon}</span>
      </div>
      <ul tabIndex={0} className="dropdown-content menu bg-base-100 rounded-box z-10 w-40 p-2 shadow">
        {OPTIONS.map((o) => (
          <li key={o.mode}>
            <button className={o.mode === mode ? "menu-active" : ""} onClick={() => setMode(o.mode)}>
              <span className="w-4 text-center">{o.icon}</span> {o.label}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Linha "Tema" do menu do perfil: três botões grandes, fáceis de tocar no celular. */
export function ThemeMenuRow() {
  const mode = useMode();
  return (
    <li className="menu-title normal-case">
      <div className="flex flex-col items-stretch gap-2">
        <span>Tema</span>
        <div className="join w-full" role="radiogroup" aria-label="Tema">
          {OPTIONS.map((o) => (
            <button
              key={o.mode}
              type="button"
              role="radio"
              aria-checked={o.mode === mode}
              onClick={() => setMode(o.mode)}
              className={`btn join-item flex-1 h-12 flex-col gap-0.5 px-1 text-[0.7rem] ${o.mode === mode ? "btn-primary" : "btn-soft"}`}
            >
              <span className="text-lg leading-none">{o.icon}</span>
              {o.label}
            </button>
          ))}
        </div>
      </div>
    </li>
  );
}
