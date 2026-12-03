import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Avatar } from "@/components/avatar";
import { BottomNav, TopNav } from "@/components/app-nav";
import { ServiceWorkerRegister } from "@/components/pwa";
import { ThemeMenuRow, ThemeToggle } from "@/components/theme-toggle";
import { getCurrentUser, isSuperadmin } from "@/lib/auth";
import { getSettings } from "@/lib/settings";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  // As checagens de senha provisória/cadastro incompleto ficam nas páginas (requireUser),
  // que sabem para onde voltar depois (?next=); aqui só precisa do usuário para o menu.
  const [user, { clubName }] = await Promise.all([getCurrentUser(), getSettings()]);
  if (!user) redirect("/sair");
  const isSuper = isSuperadmin(user);

  return (
    <>
      <ServiceWorkerRegister />
      <header
        className="sticky top-0 z-30 border-b border-base-300/60 bg-base-100/80 backdrop-blur-lg"
        style={{ paddingTop: "env(safe-area-inset-top)" }}
      >
        <div className="mx-auto flex h-16 w-full max-w-3xl items-center gap-3 px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5 min-w-0 mr-auto">
            <Image src="/icons/icon-192.png" alt="" width={32} height={32} className="rounded-lg shrink-0" priority />
            <span className="font-semibold text-lg tracking-tight truncate">{clubName}</span>
          </Link>
          <TopNav />
          <ThemeToggle className="hidden sm:block" />
          <div className="dropdown dropdown-end">
            <div
              tabIndex={0}
              role="button"
              className="rounded-full cursor-pointer ring-2 ring-transparent hover:ring-primary/30 transition"
              aria-label={`Menu de ${user.name}`}
            >
              <Avatar user={user} size="size-10" className="text-sm" />
            </div>
            <ul tabIndex={0} className="dropdown-content menu bg-base-100 rounded-box z-10 mt-3 w-60 p-2 shadow-lg border border-base-300/60">
              <li className="menu-title">
                <span className="text-base-content font-semibold normal-case">{user.name}</span>
                <span className="font-normal normal-case">{user.email}</span>
              </li>
              <li><Link href="/">Início</Link></li>
              <li><Link href="/eventos/novo">Organizar vôlei</Link></li>
              <li><Link href="/grupos/novo">Criar grupo</Link></li>
              <li><Link href="/modelos">Meus modelos</Link></li>
              <li><Link href="/?tutorial=criar-evento">Tutorial: organizar vôlei</Link></li>
              {isSuper && (
                <>
                  <li className="menu-title">Administração</li>
                  <li><Link href="/admin/eventos">Todos os vôleis</Link></li>
                  <li><Link href="/admin/usuarios">Pessoas</Link></li>
                  <li><Link href="/admin/config">Configurações</Link></li>
                </>
              )}
              <div className="divider my-1" />
              <ThemeMenuRow />
              <div className="divider my-1" />
              <li><Link href="/perfil">Meu perfil e notificações</Link></li>
              <li><Link href="/trocar-senha">Trocar senha</Link></li>
              <li><a href="/sair">Sair</a></li>
            </ul>
          </div>
        </div>
      </header>
      <main
        className="mx-auto w-full max-w-3xl flex-1 px-4 pt-6 sm:px-6 sm:pt-10 pb-28 sm:pb-16"
      >
        {children}
      </main>
      <BottomNav />
    </>
  );
}
