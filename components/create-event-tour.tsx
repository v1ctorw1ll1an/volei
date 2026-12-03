"use client";

import { driver, type DriveStep, type Driver } from "driver.js";
import "driver.js/dist/driver.css";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef } from "react";

// Tutorial guiado (tela escurecida + destaque) de como organizar um vôlei.
// Parte "inicio" roda na página inicial; quem ainda não tem grupo passa pela parte
// "grupo" (criar o grupo) antes da parte "formulario" (o vôlei em si).

const DONE_KEY = "volei-tutorial-criar-evento";
// Marca, durante o tutorial, que a pessoa passou pela criação do grupo (muda a contagem de passos).
const VIA_GROUP_KEY = "volei-tutorial-via-grupo";
const FORM_URL = "/eventos/novo?tutorial=1";
const GROUP_URL = "/grupos/novo?organizar=1&tutorial=1";
const START_STEPS = 2;
const GROUP_STEPS = 2;
const FORM_STEPS = 10;

type Part = "inicio" | "grupo" | "formulario";

function buildSteps(part: Part, hasGroup: boolean, next: () => void): DriveStep[] {
  if (part === "inicio") {
    if (!hasGroup) {
      return [
        {
          popover: {
            title: "Vamos organizar um vôlei 🏐",
            description:
              "Todo vôlei acontece dentro de um <b>grupo</b> — a turma que joga junto. Primeiro você cria o grupo, " +
              "depois marca o jogo e manda o link. Use <b>Próximo</b> para avançar ou o <b>×</b> para sair.",
          },
        },
        {
          element: '[data-tour="novo-evento"]',
          disableActiveInteraction: true,
          popover: {
            title: "Primeiro, o grupo",
            description:
              "Você ainda não está em nenhum grupo. Ao tocar em <b>Organizar vôlei</b> você cria o grupo antes — " +
              "ele organiza as finanças (o caixa do grupo) e guarda o histórico dos vôleis.",
            side: "bottom",
            align: "end",
            nextBtnText: "Criar o grupo →",
            onNextClick: next,
          },
        },
      ];
    }
    return [
      {
        popover: {
          title: "Vamos organizar um vôlei 🏐",
          description:
            "Em poucos passos você marca um jogo num dos seus grupos e manda o link para a turma entrar na lista. " +
            "Use <b>Próximo</b> para avançar ou o <b>×</b> para sair do tutorial.",
        },
      },
      {
        element: '[data-tour="novo-evento"]',
        disableActiveInteraction: true,
        popover: {
          title: "Comece por aqui",
          description: "O botão <b>Organizar vôlei</b> abre o formulário. Vamos até lá?",
          side: "bottom",
          align: "end",
          nextBtnText: "Abrir formulário →",
          onNextClick: next,
        },
      },
    ];
  }
  if (part === "grupo") {
    return [
      {
        element: '[data-tour="grupo-nome"]',
        popover: {
          title: "Dê um nome ao grupo",
          description:
            "É a turma, ex.: <i>Vôlei da firma</i>. O grupo guarda o <b>caixa</b> (a sobra de quem entra depois do " +
            "prazo) e o histórico de todos os vôleis. A turma entra pelo link do grupo ou de um vôlei.",
          side: "bottom",
        },
      },
      {
        element: '[data-tour="grupo-criar"]',
        popover: {
          title: "Crie e siga para o vôlei",
          description:
            "Toque em <b>Criar grupo e organizar vôlei</b>: você volta para o formulário do vôlei, já com o grupo " +
            "escolhido, e o tutorial continua de lá.",
          side: "top",
          doneBtnText: "Entendi!",
        },
      },
    ];
  }
  return [
    {
      element: '[data-tour="grupo"]',
      disableActiveInteraction: true,
      popover: {
        title: "O grupo do vôlei",
        description:
          "O vôlei fica neste grupo: quem entrar pelo link passa a fazer parte dele, e o caixa do grupo pode " +
          "ajudar a pagar a quadra.",
        side: "bottom",
      },
    },
    {
      element: '[data-tour="modelos"]',
      disableActiveInteraction: true,
      popover: {
        title: "Use um modelo (opcional)",
        description:
          "Se o jogo se repete — toda quinta, por exemplo — escolha um modelo salvo: local, horário, " +
          "vagas e valor já vêm preenchidos. Sem modelo, é só preencher à mão (e dá para salvar um depois).",
        side: "bottom",
      },
    },
    {
      element: '[data-tour="titulo"]',
      popover: {
        title: "Dê um nome",
        description: "É o que a turma vê no link e na lista de vôleis. Ex.: <i>Vôlei de quinta</i>.",
        side: "bottom",
      },
    },
    {
      element: '[data-tour="local"]',
      popover: { title: "Onde vai ser", description: "O nome da quadra ou o endereço.", side: "bottom" },
    },
    {
      element: '[data-tour="data"]',
      popover: {
        title: "Data e hora do jogo",
        description: "Toque para abrir o calendário e escolher o dia e o horário (horário de Brasília).",
        side: "bottom",
      },
    },
    {
      element: '[data-tour="prazo"]',
      popover: {
        title: "Prazo para entrar",
        description:
          "Até quando a turma entra na lista. No prazo o valor é dividido por quem está na lista e congela — " +
          "só então os participantes veem quanto pagam. Quem entrar depois paga o mesmo valor e a sobra vai " +
          "para o caixa do grupo. Use os atalhos, como <i>1 dia antes</i>.",
        side: "bottom",
      },
    },
    {
      element: '[data-tour="vagas"]',
      popover: {
        title: "Vagas",
        description:
          "Quantas pessoas cabem. Quem passar disso entra na <b>lista de espera</b>, por ordem de chegada, " +
          "e sobe sozinho se alguém sair. Deixe vazio para não ter limite.",
        side: "top",
      },
    },
    {
      element: '[data-tour="valor"]',
      popover: {
        title: "Valor da quadra",
        description:
          "Informe o <b>total</b> da quadra. Até o prazo só a organização vê a estimativa por pessoa; no prazo " +
          "o valor fecha para todos.",
        side: "top",
      },
    },
    {
      element: '[data-tour="observacoes"]',
      popover: {
        title: "Observações",
        description: "Chave PIX, o que levar, regras do jogo… Aparece na página do vôlei.",
        side: "top",
      },
    },
    {
      element: '[data-tour="criar"]',
      popover: {
        title: "Pronto!",
        description:
          "Toque em <b>Organizar vôlei</b> (você já entra na lista). Na página do vôlei, use os botões de " +
          "convite para mandar o link no WhatsApp: quem abrir faz login ou cadastro, entra na lista e no grupo.",
        side: "top",
        doneBtnText: "Entendi!",
      },
    },
  ];
}

export function CreateEventTour({
  part,
  autoStart = false,
  hasGroup = true,
}: {
  part: Part;
  autoStart?: boolean;
  /** Na página inicial: se a pessoa já está em algum grupo (senão o tutorial passa por criar um). */
  hasGroup?: boolean;
}) {
  const router = useRouter();
  const tour = useRef<Driver | null>(null);

  const start = useCallback(() => {
    tour.current?.destroy();
    if (part === "inicio") sessionStorage.removeItem(VIA_GROUP_KEY);
    const viaGroup = part === "grupo" || (part === "formulario" && sessionStorage.getItem(VIA_GROUP_KEY) === "1");
    if (part === "grupo") sessionStorage.setItem(VIA_GROUP_KEY, "1");
    const total = START_STEPS + (viaGroup || (part === "inicio" && !hasGroup) ? GROUP_STEPS : 0) + FORM_STEPS;
    const offset = part === "inicio" ? 0 : part === "grupo" ? START_STEPS : START_STEPS + (viaGroup ? GROUP_STEPS : 0);
    const d = driver({
      steps: buildSteps(part, hasGroup, () => {
        d.destroy();
        router.push(hasGroup ? FORM_URL : GROUP_URL);
      }),
      showProgress: true,
      popoverClass: "volei-tour",
      overlayOpacity: 0.7,
      stagePadding: 6,
      stageRadius: 12,
      overlayClickBehavior: () => {}, // toque fora não fecha sem querer (celular)
      nextBtnText: "Próximo →",
      prevBtnText: "← Voltar",
      doneBtnText: "Concluir",
      onPopoverRender: (popover, { state }) => {
        popover.progress.textContent = `Passo ${offset + (state.activeIndex ?? 0) + 1} de ${total}`;
      },
      onDestroyed: () => {
        localStorage.setItem(DONE_KEY, "1");
        if (part === "formulario") sessionStorage.removeItem(VIA_GROUP_KEY);
      },
    });
    tour.current = d;
    d.drive();
  }, [part, hasGroup, router]);

  useEffect(() => {
    // Na página inicial, abre sozinho no primeiro acesso de quem organiza.
    const firstVisit = part === "inicio" && !localStorage.getItem(DONE_KEY);
    if (!autoStart && !firstVisit) return;
    // Tira o ?tutorial da URL para não reabrir ao recarregar.
    if (autoStart) {
      const url = new URL(window.location.href);
      url.searchParams.delete("tutorial");
      window.history.replaceState(null, "", url.pathname + url.search);
    }
    const timer = setTimeout(start, 300);
    return () => clearTimeout(timer);
  }, [autoStart, part, start]);

  useEffect(() => () => tour.current?.destroy(), []);

  if (part !== "inicio") return null;
  return (
    <button type="button" onClick={start} className="btn btn-ghost btn-sm">
      Como criar?
    </button>
  );
}
