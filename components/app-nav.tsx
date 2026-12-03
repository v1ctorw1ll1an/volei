"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS = [
  { href: "/", label: "Início", icon: "home", match: (p: string) => p === "/" || p.startsWith("/grupos") },
  { href: "/eventos/novo", label: "Organizar", icon: "plus", match: (p: string) => p === "/eventos/novo" },
  { href: "/modelos", label: "Modelos", icon: "copy", match: (p: string) => p.startsWith("/modelos") },
  { href: "/perfil", label: "Perfil", icon: "user", match: (p: string) => p.startsWith("/perfil") },
] as const;

function Icon({ name, className = "size-6" }: { name: (typeof ITEMS)[number]["icon"]; className?: string }) {
  const paths = {
    home: "M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
    plus: "M12 5v14M5 12h14",
    copy: "M8 8h11v11H8zM5 16V5h11",
    user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-7 9a7 7 0 0 1 14 0",
  } as const;
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d={paths[name]} />
    </svg>
  );
}

/** Links principais no cabeçalho (telas largas). */
export function TopNav() {
  const pathname = usePathname();
  return (
    <nav className="hidden sm:flex items-center gap-1">
      {ITEMS.filter((i) => i.icon !== "user").map((item) => (
        <Link
          key={item.href}
          href={item.href}
          className={`btn btn-sm ${item.match(pathname) ? "btn-soft btn-primary" : "btn-ghost"}`}
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );
}

/**
 * Barra inferior no celular, como num app: a aba ativa ganha uma bolha em relevo que
 * desliza até ela, e o ícone sobe para dentro da bolha (estilos em globals.css → .tabbar).
 */
export function BottomNav() {
  const pathname = usePathname();
  const activeIndex = ITEMS.findIndex((i) => i.match(pathname));
  return (
    <nav className="tabbar sm:hidden fixed inset-x-0 bottom-0 z-30" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
      <ul className="relative grid grid-cols-4">
        <li
          aria-hidden
          className="tabbar-indicator"
          style={{ transform: `translateX(${Math.max(activeIndex, 0) * 100}%)`, opacity: activeIndex < 0 ? 0 : 1 }}
        >
          <span className="tabbar-bubble" />
        </li>
        {ITEMS.map((item) => {
          const active = item.match(pathname);
          return (
            <li key={item.href} className="relative z-10">
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`tabbar-item ${active ? "is-active" : ""}`}
              >
                <span className="tabbar-icon">
                  <Icon name={item.icon} />
                </span>
                <span className="tabbar-label">{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
