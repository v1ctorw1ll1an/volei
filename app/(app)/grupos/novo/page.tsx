import Link from "next/link";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { CreateEventTour } from "@/components/create-event-tour";
import { requireUser } from "@/lib/auth";
import { createGroup } from "@/lib/actions/groups";

export const metadata = { title: "Criar grupo" };

export default async function NewGroupPage({ searchParams }: PageProps<"/grupos/novo">) {
  await requireUser({ next: "/grupos/novo" });
  const { organizar, tutorial } = await searchParams;
  const fromOrganize = organizar === "1";
  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link href="/" className="link link-hover text-sm">← Início</Link>
        <h1 className="text-3xl font-bold tracking-tight mt-1">Criar grupo do vôlei</h1>
        <p className="text-base-content/70 text-sm">
          A turma entra no grupo pelo link. Dentro dele qualquer pessoa organiza um vôlei, e a sobra dos pagamentos
          vira o caixa do grupo.
        </p>
      </div>
      {tutorial && <CreateEventTour part="grupo" autoStart />}
      {fromOrganize && (
        <div role="alert" className="alert alert-info alert-soft text-sm">
          <span>
            <strong>Antes de organizar um vôlei, crie o grupo dele.</strong> Isso ajuda a organizar as finanças do
            grupo e mantém um histórico dele. Depois de criar você volta direto para o formulário do vôlei.
          </span>
        </div>
      )}
      <div className="card bg-base-100 shadow-sm">
        <div className="card-body p-5 sm:p-6">
          <ActionForm
            action={createGroup}
            hidden={{ organizar: fromOrganize ? "1" : "", tutorial: tutorial ? "1" : "" }}
            className="flex flex-col gap-4"
          >
            <label className="fieldset" data-tour="grupo-nome">
              <span className="fieldset-legend">Nome do grupo</span>
              <input name="name" required maxLength={60} className="input w-full" placeholder="Vôlei da firma" />
            </label>
            <div data-tour="grupo-criar" className="flex flex-col">
              <SubmitButton className="btn btn-primary">
                {fromOrganize ? "Criar grupo e organizar vôlei" : "Criar grupo"}
              </SubmitButton>
            </div>
          </ActionForm>
        </div>
      </div>
    </div>
  );
}
