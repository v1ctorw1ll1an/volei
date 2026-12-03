# 🏐 Vôlei

App para organizar o vôlei da turma no lugar da lista do WhatsApp: **grupos**, quem vai em cada jogo, lista de
espera, divisão do valor da quadra, controle de quem já pagou e um **caixa do grupo** com as sobras. Os
comprovantes continuam no WhatsApp — o app guarda só o status (não pago → aguardando → pago).

Funciona no navegador e pode ser **instalado como app** (PWA), com **notificações push**.

**Stack:** Next.js 16 (App Router + Server Actions) · React 19 · Prisma 7 + Postgres (Neon em produção) ·
Tailwind v4 + daisyUI 5 · auth própria (bcrypt + cookie JWT com `jose`) · Web Push (`web-push`) · hospedagem na Vercel.

---

## Sumário

- [Como o sistema funciona](#como-o-sistema-funciona)
- [Desenvolvendo localmente](#desenvolvendo-localmente)
- [Subindo para o GitHub](#subindo-para-o-github)
- [Deploy na Vercel](#deploy-na-vercel)
- [Estrutura do código](#estrutura-do-código)

---

## Como o sistema funciona

### Grupos

- Qualquer pessoa cria uma conta (nome, e-mail, WhatsApp e senha) e pode **criar um grupo do vôlei** — a turma
  que joga junto.
- A turma entra no grupo pelo **link do grupo**, ou ao entrar num vôlei pelo link (entrar num vôlei também coloca
  a pessoa no grupo dele).
- O grupo guarda o **histórico** dos vôleis e o **caixa**.
- Todo vôlei pertence a um grupo: quem ainda não tem grupo é levado a criar um antes de organizar o primeiro vôlei.

### Organizar um vôlei

- Qualquer membro do grupo **organiza um vôlei** (nome, local, data e hora, prazo para entrar, vagas, valor da
  quadra, observações) e **já entra na lista**.
- Quem criou o vôlei pode tornar outros membros **admins do vôlei**, que ajudam com a lista, os pagamentos e a
  edição. Só quem criou escolhe os admins e exclui o vôlei.
- O vôlei é compartilhado **por link** (botões "Enviar no WhatsApp" e "Copiar link"). Quem abre sem estar logado
  passa pelo login ou cadastro e volta direto para o vôlei.
- Vagas são opcionais; quem passa da capacidade entra na **lista de espera** por ordem de chegada e sobe sozinho
  quando abre vaga.
- A organização vê o WhatsApp dos participantes, reordena a fila e pode **remover** alguém. Cada remoção fica no
  **histórico de removidos** (quem, quando, por quem e se já tinha pago). A pessoa pode voltar pelo link.
- Cada pessoa pode salvar **modelos** de vôlei (local, dia, horário, vagas e valor) para reaproveitar.

### Prazo, valor por pessoa e caixa do grupo

1. **Até o prazo**, o valor por pessoa fica **oculto para os participantes** (aparece "Em breve"). Só a
   organização vê a estimativa (valor da quadra ÷ confirmados).
2. **No fim do prazo**, o valor é dividido entre quem está na lista (dentro das vagas) e **congela**. A partir daí
   todos veem o valor e o botão **"Paguei"** é liberado.
3. **Quem entra depois do prazo paga o mesmo valor** — o sistema não recalcula. A sobra dos pagamentos
   confirmados vai para o **caixa do grupo**.
4. Ao organizar outro vôlei, dá para **usar do caixa**: o valor usado é abatido da quadra antes de dividir.

Caixa do grupo = soma das sobras − o que cada vôlei usou. Vôleis cancelados não contam. Nada é lançado à mão:
o caixa é calculado a partir dos vôleis (`lib/cash.ts`).

> Não há agendador: o valor é gravado na **primeira visita ou ação depois do prazo** (`lib/freeze.ts`), sempre
> contando só quem entrou até o prazo — o resultado é o mesmo que seria na hora exata.

### Pagamentos

O participante paga por fora (PIX etc.), toca em **"Paguei"** e manda o comprovante no WhatsApp. A organização
**confirma** ou **recusa**. Depois do prazo, quem entrou antes dele não sai sozinho da lista (o valor já foi
dividido contando com a pessoa): precisa falar com a organização.

### App instalável e notificações

- **PWA:** dá para instalar na tela de início (Android, iPhone e computador). O convite aparece no início; no
  iPhone é pelo **Compartilhar → Adicionar à Tela de Início**.
- **Notificações push** (ative no início ou em **Meu perfil**): vôlei novo no grupo, valor fechado no prazo, vaga
  liberada na lista de espera, pagamento confirmado ou recusado, "paguei" para conferir (para a organização),
  removido da lista e virou admin de um vôlei. No iPhone, só funcionam com o app instalado.
- **Avisos agendados** (a cada 15 minutos, pelo agendador da Vercel): quando o **prazo fecha**, o valor congela
  e quem está confirmado e ainda não pagou recebe "💰 Valor fechado"; no **dia do vôlei** (a partir das 7h, ou
  2h antes de jogos bem cedo), quem está na lista recebe "🏐 Hoje tem vôlei!", com o valor para quem falta pagar.
  Cada aviso sai uma vez só por vôlei.
- **Foto de perfil** em **Meu perfil**: o aparelho recorta e reduz a foto (256×256, uns 20 KB) e ela fica no
  próprio Postgres; aparece no menu, nas listas dos vôleis e no grupo.
- **Tema** claro, escuro ou automático: no menu da foto (canto superior direito).

### Papéis

| Papel | Pode |
| --- | --- |
| Usuário | Criar grupos; organizar vôleis nos grupos de que participa; entrar em grupos e vôleis pelo link |
| Admin do grupo | Quem criou o grupo (e quem ele promover): renomear o grupo, promover e remover membros |
| Admin do vôlei | Quem criou o vôlei (e quem ele escolher): lista, pagamentos, edição, encerrar/cancelar |
| Superadmin | Tudo acima + editar qualquer vôlei, ver todos os vôleis, gerenciar pessoas (senha provisória, desativar), temas e nome do clube |

Esqueceu a senha? Só o superadmin redefine (senha provisória, com troca obrigatória no próximo login). O WhatsApp
de suporte configurado em **Configurações** aparece na tela de login.

**Proteções:** campo-armadilha contra robôs no cadastro; limite de 5 cadastros por hora por IP e de erros de login
(8 por e-mail e 20 por IP a cada 15 minutos). Toda server action confere o papel da pessoa no servidor.

---

## Desenvolvendo localmente

### Pré-requisitos

- **Node.js 22 ou mais novo** e npm
- **Docker** (para o Postgres local) — ou qualquer Postgres acessível
- Git

### 1. Clonar e instalar

```bash
git clone https://github.com/<seu-usuario>/volei.git
cd volei
npm install            # também roda `prisma generate`
```

### 2. Subir o Postgres

```bash
docker run -d --name volei-pg -e POSTGRES_PASSWORD=volei -e POSTGRES_DB=volei -p 54329:5432 postgres:17-alpine
```

Nas próximas vezes, basta `docker start volei-pg`.

### 3. Configurar o `.env`

```bash
cp .env.example .env
```

| Variável | Obrigatória | Para quê |
| --- | --- | --- |
| `DATABASE_URL` | sim | `postgresql://postgres:volei@localhost:54329/volei` com o Docker acima |
| `AUTH_SECRET` | sim | Assina o cookie de sessão. Gere com `openssl rand -base64 32` |
| `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` | para o seed | Superadmin criado pelo `npm run db:seed` (`SEED_ADMIN_NAME` e `SEED_ADMIN_WHATSAPP` são opcionais) |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | não | Notificações push. Gere as chaves com `npx web-push generate-vapid-keys`; `VAPID_SUBJECT` é um `mailto:` de contato. Sem elas o app funciona, só não envia push |
| `CRON_SECRET` | não (local) | Protege `/api/agendador`, chamado pelo agendador da Vercel. Gere com `openssl rand -hex 24`. Para rodar o agendador à mão: `curl -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/agendador` |
| `RESEND_API_KEY`, `EMAIL_FROM` | não | Envio de e-mail pelo Resend. Sem a chave, nenhum e-mail é enviado |

O `.env` nunca vai para o Git (está no `.gitignore`); só o `.env.example` é versionado.

### 4. Criar as tabelas e o superadmin

```bash
npm run db:migrate     # aplica as migrações em prisma/migrations
npm run db:seed        # cria o superadmin (senha provisória: troca no primeiro login)
```

### 5. Rodar

```bash
npm run dev            # http://localhost:3000
```

Entre com o e-mail e a senha do seed. Para testar vários papéis ao mesmo tempo, crie outras contas em
`/cadastro` usando janelas anônimas.

### Scripts

| Comando | O que faz |
| --- | --- |
| `npm run dev` | Servidor de desenvolvimento (Turbopack) |
| `npm run build` / `npm start` | Build e servidor de produção local |
| `npm run typecheck` | Checagem de tipos (`tsc --noEmit`) |
| `npm run lint` | ESLint |
| `npm run db:migrate` | Cria/aplica migrações (`prisma migrate dev`) |
| `npm run db:seed` | Cria o superadmin |
| `npx prisma studio` | Interface para ver e editar o banco |

### Mudando o banco

1. Edite `prisma/schema.prisma`.
2. Rode `npx prisma migrate dev --name descricao-curta`. Isso cria a migração em `prisma/migrations/` e
   atualiza o banco local.
3. Se a migração mexe em dados existentes (coluna obrigatória nova, por exemplo), use
   `npx prisma migrate dev --create-only --name ...`, ajuste o SQL gerado e rode `npx prisma migrate dev`.
4. Versione a pasta da migração junto com o código. Em produção ela é aplicada no deploy.

### Testando PWA e notificações

- No computador, Chrome e Edge aceitam service worker e push em `http://localhost`.
- No celular é preciso **HTTPS**: use um deploy de preview da Vercel ou rode `npx next dev --experimental-https`.
- Para testar o envio, ative em **Meu perfil** e toque em **"Enviar notificação de teste"**.
- No iPhone, instale o app na tela de início antes de ativar.

### Antes de abrir um PR

```bash
npm run typecheck && npm run lint
```

> Esta versão do Next.js tem mudanças em relação às anteriores. Consulte a documentação que vem no pacote, em
> `node_modules/next/dist/docs/`, antes de usar uma API que você não conhece (veja `AGENTS.md`).

---

## Subindo para o GitHub

### Primeira vez (repositório novo)

1. Crie um repositório vazio no GitHub (sem README nem `.gitignore`, porque o projeto já tem).
2. Na pasta do projeto:

```bash
git init                      # só se ainda não for um repositório
git add .
git commit -m "Primeira versão"
git branch -M main
git remote add origin https://github.com/<seu-usuario>/volei.git
git push -u origin main
```

Confira com `git status` que nenhum `.env` entrou no commit. O `.gitignore` já exclui `.env*` (menos o
`.env.example`), `node_modules`, `.next`, `.vercel` e o cliente gerado do Prisma.

### No dia a dia

O fluxo recomendado é trabalhar numa branch e abrir um pull request:

```bash
git checkout -b minha-mudanca
# ... edite, rode typecheck e lint ...
git add .
git commit -m "Descreve o que mudou"
git push -u origin minha-mudanca
```

No GitHub, abra o pull request da branch para a `main`. Com a Vercel conectada, cada PR ganha uma **URL de
preview** para testar antes de juntar. Ao fazer o merge na `main`, a Vercel publica em produção.

Para mudanças pequenas direto na `main`:

```bash
git add .
git commit -m "Descreve o que mudou"
git push
```

---

## Deploy na Vercel

O plano gratuito da Vercel com o Neon (Postgres) é suficiente.

1. Suba o repositório no GitHub (veja acima) e, na Vercel, **Add New → Project** e importe o repositório.
2. Em **Storage → Marketplace**, adicione o **Neon** ao projeto. Ele cria `DATABASE_URL` e
   `DATABASE_URL_UNPOOLED`.
3. Em **Settings → Environment Variables**, defina:
   - `AUTH_SECRET` (`openssl rand -base64 32`);
   - para notificações: `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` e `VAPID_SUBJECT`. Gere um par
     novo para produção; não reaproveite o do desenvolvimento;
   - `CRON_SECRET` (`openssl rand -hex 24`, tipo **Secret**): sem ele o agendador recebe 401 e os avisos de
     prazo e de dia do vôlei não saem;
   - opcional: `RESEND_API_KEY` e `EMAIL_FROM`.
4. Faça o deploy. O script `vercel-build` roda `prisma migrate deploy` (aplica as migrações pendentes) antes do
   `next build`.
5. Crie o superadmin uma vez, apontando para o banco de produção:

   ```bash
   DATABASE_URL="<url do Neon>" SEED_ADMIN_EMAIL="voce@exemplo.com" SEED_ADMIN_PASSWORD="provisoria" npm run db:seed
   ```

A partir daí, todo push na `main` publica em produção e todo PR gera um preview.

O agendamento está no `vercel.json` (`schedules` → `avisos-do-volei`, a cada 15 minutos, chamando
`/api/agendador`). Ele começa ativo só em produção; veja as execuções em **Project → Schedules**, onde também há
**Run Schedule** para rodar na hora. No plano gratuito, cada execução pode atrasar até 15 minutos.

### Atualizando uma instalação que já existe

A migração `grupos` cria um grupo inicial, **"Grupo do vôlei"**, com todo mundo que já criou ou participou de
algum vôlei, e coloca nele todos os vôleis existentes (o prazo deles fica igual ao horário do jogo). Quem só
tinha criado a conta começa sem grupo e é levado a criar um, ou entra pelo link de um grupo ou vôlei. Os bloqueios
antigos deixam de existir.

---

## Estrutura do código

```text
app/
  login/, cadastro/, trocar-senha/, completar-cadastro/, sair/   # autenticação
  (app)/page.tsx                      # início: meus grupos + próximos vôleis
  (app)/grupos/[id], grupos/novo      # grupo: vôleis, caixa, pessoas, link de convite
  (app)/eventos/novo                  # organizar vôlei (escolha do grupo + formulário)
  (app)/eventos/[id]/, [id]/editar    # vôlei: visitante / participante / organização
  (app)/modelos/, perfil/             # modelos de vôlei; perfil e notificações
  (app)/admin/{eventos,usuarios,config}/   # só superadmin
  manifest.ts                         # manifest do PWA
  api/agendador/                      # tarefas agendadas (protegida por CRON_SECRET)
  api/avatar/[userId]/                # fotos de perfil (só com login)
components/
  session-form.tsx date-time-picker.tsx    # formulário do vôlei e seletor de data/prazo
  session-card.tsx share-link.tsx app-nav.tsx pwa.tsx create-event-tour.tsx …
lib/
  auth.ts session.ts                  # senha, cookie, requireUser/requireAuth/requireManager/requireMember
  queue.ts pricing.ts freeze.ts       # confirmados × espera, divisão do valor, congelamento no prazo
  cash.ts                             # caixa do grupo (calculado a partir dos vôleis)
  push.ts notify.ts                   # Web Push (no-op sem chaves VAPID) e os avisos de cada momento
  scheduler.ts                        # prazo vencido → congela e avisa; "Hoje tem vôlei!"
  actions/*.ts                        # server actions (todas checam o papel no servidor)
  rate-limit.ts whatsapp.ts email.ts  # limite de tentativas; WhatsApp; e-mail opcional (Resend)
public/sw.js, public/icons/           # service worker (recebe push, abre o vôlei) e ícones do app
proxy.ts                              # sem login → /login; senha provisória → /trocar-senha
prisma/schema.prisma, prisma/migrations/, prisma/seed.ts
```
