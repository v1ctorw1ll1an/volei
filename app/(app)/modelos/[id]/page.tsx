import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { TemplateForm } from "@/components/template-form";
import { deleteTemplate } from "@/lib/actions/templates";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";

export const metadata = { title: "Editar modelo" };

export default async function EditTemplatePage({ params }: PageProps<"/modelos/[id]">) {
  const user = await requireUser();
  const { id } = await params;
  const template = await db.sessionTemplate.findFirst({ where: { id, ownerId: user.id } });
  if (!template) notFound();

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link href="/modelos" className="link link-hover text-sm">← Modelos</Link>
        <h1 className="text-3xl font-bold tracking-tight mt-1">Editar modelo</h1>
      </div>
      <div className="card bg-base-100 shadow-sm">
        <div className="card-body p-5 sm:p-6">
          <TemplateForm values={template} />
        </div>
      </div>
      <ActionForm
        action={deleteTemplate}
        hidden={{ id: template.id }}
        confirm={{
          title: "Excluir este modelo?",
          message: "Os eventos já criados com ele não são afetados.",
          confirmLabel: "Excluir",
          tone: "danger",
        }}
      >
        <SubmitButton className="btn btn-ghost btn-sm text-error">Excluir modelo</SubmitButton>
      </ActionForm>
    </div>
  );
}
