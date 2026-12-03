"use client";

import { useCallback, useEffect, useState } from "react";
import { deletePushSubscription, savePushSubscription, sendTestPush } from "@/lib/actions/push";

const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";
const DISMISS_KEY = "volei-pwa-prompt-dispensado";

function urlBase64ToUint8Array(base64: string) {
  const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(padded);
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

const isStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;
const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent);

/** Registra o service worker (uma vez, em qualquer página logada). */
export function ServiceWorkerRegister() {
  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {});
    }
  }, []);
  return null;
}

type PushState = "loading" | "unsupported" | "needs-install" | "denied" | "off" | "on";

/** Estado e ações das notificações push neste aparelho. */
export function usePush() {
  const [state, setState] = useState<PushState>("loading");
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    const supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
    if (!supported || !VAPID_PUBLIC_KEY) {
      // No iPhone, push só funciona com o app instalado na tela de início.
      setState(isIOS() && !isStandalone() ? "needs-install" : "unsupported");
      return;
    }
    if (Notification.permission === "denied") return setState("denied");
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (sub) await savePushSubscription(sub.toJSON()).catch(() => {}); // mantém o dono atualizado
    setState(sub ? "on" : "off");
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- lê APIs do navegador ao montar
    refresh();
  }, [refresh]);

  const enable = useCallback(async () => {
    setBusy(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") return setState(permission === "denied" ? "denied" : "off");
      const reg = await navigator.serviceWorker.ready;
      const sub =
        (await reg.pushManager.getSubscription()) ??
        (await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
        }));
      await savePushSubscription(sub.toJSON());
      setState("on");
    } finally {
      setBusy(false);
    }
  }, []);

  const disable = useCallback(async () => {
    setBusy(true);
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await deletePushSubscription(sub.endpoint);
        await sub.unsubscribe();
      }
      setState("off");
    } finally {
      setBusy(false);
    }
  }, []);

  return { state, busy, enable, disable };
}

/** Cartão de notificações para a página de perfil. */
export function NotificationSettings() {
  const { state, busy, enable, disable } = usePush();
  const [tested, setTested] = useState(false);

  return (
    <div className="card bg-base-100 shadow-sm">
      <div className="card-body gap-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="card-title text-base">Notificações</h2>
            <p className="text-sm text-base-content/70">
              Avisos de vôlei novo no grupo, valor fechado no prazo, vaga liberada na lista de espera e pagamento
              confirmado.
            </p>
          </div>
          {(state === "on" || state === "off") && (
            <input
              type="checkbox"
              className="toggle toggle-primary mt-1"
              checked={state === "on"}
              disabled={busy}
              onChange={() => (state === "on" ? disable() : enable())}
              aria-label="Receber notificações neste aparelho"
            />
          )}
        </div>
        {state === "loading" && <span className="loading loading-dots loading-sm" />}
        {state === "on" && (
          <div className="flex flex-wrap items-center gap-3">
            <span className="badge badge-success badge-soft">Ativas neste aparelho</span>
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              onClick={async () => {
                await sendTestPush();
                setTested(true);
              }}
            >
              {tested ? "Enviada ✓" : "Enviar notificação de teste"}
            </button>
          </div>
        )}
        {state === "denied" && (
          <p className="text-sm text-warning">
            As notificações estão bloqueadas neste navegador. Libere nas configurações do site (ícone do cadeado ao
            lado do endereço) e recarregue a página.
          </p>
        )}
        {state === "needs-install" && <IOSInstallSteps />}
        {state === "unsupported" && (
          <p className="text-sm text-base-content/70">Este navegador não aceita notificações push.</p>
        )}
      </div>
    </div>
  );
}

function IOSInstallSteps() {
  return (
    <p className="text-sm text-base-content/80">
      No iPhone, as notificações funcionam com o app instalado: toque em <strong>Compartilhar</strong>{" "}
      <span aria-hidden>⬆️</span> e depois em <strong>Adicionar à Tela de Início</strong>. Abra o app pela tela de
      início e ative aqui.
    </p>
  );
}

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

/**
 * Convite discreto na página inicial: instalar o app e/ou ativar as notificações.
 * Some quando já está tudo feito ou se a pessoa dispensar.
 */
export function PwaPrompt() {
  const { state, busy, enable } = usePush();
  const [installEvent, setInstallEvent] = useState<InstallEvent | null>(null);
  const [standalone, setStandalone] = useState(true);
  const [ios, setIos] = useState(false);
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect -- lê APIs do navegador ao montar */
    setStandalone(isStandalone());
    setIos(isIOS());
    setDismissed(localStorage.getItem(DISMISS_KEY) === "1");
    /* eslint-enable react-hooks/set-state-in-effect */
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as InstallEvent);
    };
    const onInstalled = () => {
      setInstallEvent(null);
      setStandalone(true);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const canInstall = !standalone && (installEvent !== null || ios);
  const canNotify = state === "off";
  if (dismissed || state === "loading" || (!canInstall && !canNotify)) return null;

  return (
    <div className="card bg-primary text-primary-content shadow-md">
      <div className="card-body gap-3 p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-semibold text-lg">{canInstall ? "Instale o app 🏐" : "Ative as notificações 🔔"}</h2>
            <p className="text-sm opacity-90">
              {canInstall
                ? "Abra direto da tela de início e receba avisos quando o valor fechar ou abrir uma vaga."
                : "Saiba na hora quando sair vôlei novo no grupo, o valor fechar ou abrir uma vaga para você."}
            </p>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-sm btn-circle text-primary-content"
            aria-label="Dispensar"
            onClick={() => {
              localStorage.setItem(DISMISS_KEY, "1");
              setDismissed(true);
            }}
          >
            ✕
          </button>
        </div>
        {canInstall && ios && !installEvent ? (
          <p className="text-sm bg-primary-content/10 rounded-box p-3">
            Toque em <strong>Compartilhar</strong> <span aria-hidden>⬆️</span> e depois em{" "}
            <strong>Adicionar à Tela de Início</strong>.
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {canInstall && installEvent && (
              <button
                type="button"
                className="btn btn-sm bg-primary-content text-primary border-0"
                onClick={async () => {
                  await installEvent.prompt();
                  await installEvent.userChoice;
                  setInstallEvent(null);
                }}
              >
                Instalar app
              </button>
            )}
            {canNotify && (
              <button
                type="button"
                disabled={busy}
                className={`btn btn-sm ${canInstall ? "btn-ghost text-primary-content" : "bg-primary-content text-primary border-0"}`}
                onClick={enable}
              >
                Ativar notificações
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
