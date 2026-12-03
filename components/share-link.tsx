"use client";

import { useState } from "react";

/** Botões para compartilhar um link do app (WhatsApp, copiar, compartilhar nativo do celular). */
export function ShareLink({
  path,
  title,
  message,
  heading,
  description,
}: {
  path: string;
  title: string;
  /** Texto que vai antes do link na mensagem. */
  message: string;
  heading: string;
  description: string;
}) {
  const [copied, setCopied] = useState(false);

  const url = () => `${window.location.origin}${path}`;
  const text = () => message;

  async function copy() {
    await navigator.clipboard.writeText(url());
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function share() {
    if (navigator.share) {
      try {
        await navigator.share({ title, text: text(), url: url() });
      } catch {
        // pessoa cancelou o compartilhamento
      }
    } else {
      await copy();
    }
  }

  return (
    <div className="card bg-base-100 shadow-sm" data-tour="compartilhar">
      <div className="card-body p-5 sm:p-6 gap-3">
        <div>
          <h2 className="font-semibold">{heading}</h2>
          <p className="text-sm text-base-content/70">{description}</p>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex">
          <a
            className="btn btn-success btn-sm"
            target="_blank"
            rel="noopener noreferrer"
            href="#"
            onClick={(e) => {
              e.currentTarget.href = `https://wa.me/?text=${encodeURIComponent(`${text()} ${url()}`)}`;
            }}
          >
            Enviar no WhatsApp
          </a>
          <button type="button" className="btn btn-sm" onClick={copy}>
            {copied ? "Link copiado ✓" : "Copiar link"}
          </button>
          <button type="button" className="btn btn-sm btn-ghost col-span-2 sm:hidden" onClick={share}>
            Mais opções…
          </button>
        </div>
      </div>
    </div>
  );
}
