# Aquarius Piscicultura — Catálogo e Pedidos de Peixes Ornamentais

Aplicação web full-stack desenvolvida com **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **PostgreSQL (Neon) + Prisma** e autenticação via **cookie HTTP-only (JWT + bcryptjs)**.

## Funcionalidades

- **Painel Admin (`/login` e `/`):**
  - Gerenciamento simples do catálogo (**Nome**, **Valor R$** e **Disponibilidade**, sem controle de estoque).
  - **Importação por Excel ou Imagem (botão "Importar"):** lê planilhas `.xlsx`, `.xls`, `.csv` (inclusive tabelas com cabeçalho da empresa e linhas sem preço) e imagens de tabelas via OCR em português (ou Gemini Vision opcional).
  - **Links para Clientes (botão "Links de Clientes"):** crie links sem login escolhendo quais peixes cada cliente vê e os preços aplicados de forma 100% discreta (sem mostrar desconto nem aviso de lista filtrada).
  - **Pedidos Recebidos (botão "Pedidos"):** veja o nome informado pelo cliente, telefone/WhatsApp, itens, troque o status (`Pendente`, `Confirmado`, `Entregue`, `Cancelado`) e escolha na hora se aplica **desconto final** (em `%` ou em `R$`).
  - **Usuários (botão "Usuários"):** gerencie quem tem permissão de acesso ao painel.
- **Telas do Cliente (Sem Login):**
  - **Catálogo (`/c/[token]`):** tabela limpa (`Nome` | `Valor R$` | `Quantidade` livre | `Pedido R$`). Ao finalizar, o cliente informa o próprio nome para registrar o pedido.
  - **Comprovante (`/c/[token]/pedido/[id]`):** confirmação limpa com número do pedido, itens, status e valor total.

---

## Como Hospedar Grátis Online 24h (Vercel + Neon PostgreSQL)

> Não exige cartão de crédito e o projeto já cria automaticamente as tabelas e o usuário Admin no primeiro deploy!

### Passo 1 — Criar o banco gratuito no Neon
1. Acesse **[https://neon.tech](https://neon.tech)** e crie uma conta gratuita (pode entrar com GitHub ou Google).
2. Clique em **New Project**, dê um nome (ex.: `aquarius-system`) e escolha a região mais próxima (ex.: `US East` ou `São Paulo` se disponível).
3. Na tela inicial do projeto, clique em **Connect** e copie a **Connection String** (ela começa com `postgresql://...`).

### Passo 2 — Subir o código para o GitHub
1. Crie uma conta gratuita no **[https://github.com](https://github.com)** (se ainda não tiver).
2. Crie um **New Repository** (pode deixar como **Private**), por exemplo `aquarius-system`.
3. Na pasta do projeto, abra o terminal e rode:
   ```bash
   git init
   git add .
   git commit -m "Versão inicial AquariusSystem"
   git branch -M main
   git remote add origin https://github.com/SEU-USUARIO/aquarius-system.git
   git push -u origin main
   ```

### Passo 3 — Fazer o deploy gratuito na Vercel
1. Acesse **[https://vercel.com](https://vercel.com)** e entre com sua conta do **GitHub**.
2. Clique em **Add New… → Project** e selecione o repositório `aquarius-system`.
3. Em **Environment Variables**, adicione **2 variáveis**:
   - `DATABASE_URL` → cole a URL do Neon copiada no Passo 1.
   - `JWT_SECRET` → crie uma senha secreta longa (ex.: `aquarius-prod-9823748923-segredo-forte`).
   - *(Para receber notificações de pedidos por e-mail via Gmail)*:
     - `SMTP_USER` → seu Gmail (ex.: `seuemail@gmail.com`)
     - `SMTP_PASS` → sua **Senha de App** do Google (16 letras, gerada em *Conta Google → Segurança → Verificação em duas etapas → Senhas de app*)
     - `NOTIFY_EMAIL` → e-mail onde deseja receber os avisos (se omitir, envia automaticamente para os Admins com e-mail real)
   - *(Alternativa ao Gmail)*: `RESEND_API_KEY` (conta gratuita em [resend.com](https://resend.com))
   - *(Para receber aviso de novos pedidos no WhatsApp grátis via CallMeBot)*:
     - `WHATSAPP_PHONE` → seu WhatsApp com DDI + DDD (ex.: `5581999999999`)
     - `CALLMEBOT_API_KEY` → chave obtida enviando `I allow callmebot to send me messages` para o número oficial do CallMeBot (`+34 644 37 67 94`)
   - *(Opcional)* `GEMINI_API_KEY` → se quiser leitura de fotos complexas com Gemini Vision.
4. Clique em **Deploy** e aguarde ~1–2 minutos.

Pronto! Durante o deploy, a Vercel executa automaticamente `npm run vercel-build`, que cria todas as tabelas no Neon, cria o usuário Admin inicial e publica o site em `https://seu-projeto.vercel.app`!

---

## Acesso Inicial após o Deploy

- **Painel Admin:** `https://seu-projeto.vercel.app/login`
  - **E-mail:** `admin@aquarius.com`
  - **Senha:** `Admin@123`
- **Catálogo de teste (sem login):** `https://seu-projeto.vercel.app/c/catalogo`

> **Dica:** após entrar como Admin pela primeira vez, você já pode clicar em **Importar** para subir sua planilha Excel completa e depois criar os links dos seus clientes em **Links de Clientes**!

---

## Como Rodar Localmente (com o mesmo banco Neon)

1. Copie `.env.example` para `.env` e coloque a `DATABASE_URL` do Neon e um `JWT_SECRET`.
2. Instale e sincronize o banco:
   ```bash
   npm install
   npx prisma db push
   npm run db:seed
   npm run dev
   ```
