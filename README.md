<div align="center">
  <img src="./frontend/public/main-logo.png" alt="Evolutto Logo" width="260" />

  <h1>Evolutto — Gestão de Hábitos Gamificada (RPG)</h1>

  <p>
    <strong>Transforme sua rotina em uma jornada épica de RPG. Complete hábitos, supere missões, acumule moedas e conquiste recompensas na vida real!</strong>
  </p>

  <p>
    <a href="https://evolutto.vercel.app" target="_blank">
      <img src="https://img.shields.io/badge/🌐_Live_Demo-evolutto.vercel.app-8B5CF6?style=for-the-badge" alt="Live Demo" />
    </a>
    <img src="https://img.shields.io/badge/Angular-19.2-DD0031?style=for-the-badge&logo=angular&logoColor=white" alt="Angular 19" />
    <img src="https://img.shields.io/badge/Spring_Boot-3.3.2-6DB33F?style=for-the-badge&logo=springboot&logoColor=white" alt="Spring Boot 3.3" />
    <img src="https://img.shields.io/badge/Java-21+-ED8B00?style=for-the-badge&logo=openjdk&logoColor=white" alt="Java 21" />
    <img src="https://img.shields.io/badge/PostgreSQL-16-4169E1?style=for-the-badge&logo=postgresql&logoColor=white" alt="PostgreSQL 16" />
    <img src="https://img.shields.io/badge/Storybook-10.6-FF4785?style=for-the-badge&logo=storybook&logoColor=white" alt="Storybook 10" />
  </p>
</div>

---

## 📌 1. Visão Geral do Produto

O **Evolutto** é uma plataforma full-stack de **gestão de hábitos e produtividade gamificada**. Diferente de rastreadores de hábitos tradicionais, o Evolutto combina mecânicas clássicas de RPG (**XP, Níveis, Moedas, Streaks 🔥, Missões e Penalidades/Debuffs**) com **três modos distintos de jornada** — atendendo desde usuários adultos independentes (*Lobo Solitário*) até famílias e mentores através de um módulo exclusivo de **Controle Parental (*Maker/Checker*)**.

- 🚀 **Aplicação em Produção (Vercel + Neon PostgreSQL):** [https://evolutto.vercel.app](https://evolutto.vercel.app)

---

## 🎭 2. Perfis de Jornada (Roles)

Ao criar uma conta no Evolutto, o usuário escolhe o perfil que define as regras do motor de gamificação:

| Perfil | Ícone | Autonomia | Regras de Gamificação e Validação |
| :--- | :---: | :---: | :--- |
| **Lobo Solitário** (`SOLO`) | 🐺 | **100% Independente** | • Recebe XP e Moedas imediatamente ao concluir hábitos bons.<br>• **Gerencia sua própria Lojinha** (cria, edita, exclui e resgata suas próprias recompensas).<br>• **Cria e gerencia suas próprias Missões** (Diárias, Semanais e Mensais).<br>• **Apostas reais:** executar um hábito negativo (`BAD`) desconta diretamente **-10 XP e -10 Moedas**. |
| **Aventureiro** (`ADVENTURER`) | 🎮 | **Supervisionado ou Livre** | • Focado em reforço positivo.<br>• Quando vinculado a um **Guardião**, a conclusão de hábitos bons entra como `PENDING_APPROVAL` (XP, moedas e progresso de missões só são liberados após aprovação do Guardião).<br>• Hábitos negativos aplicam **Debuff** em vez de retirar XP/Moedas conquistados. |
| **Guardião** (`GUARDIAN`) | 🛡️ | **Supervisor (*Checker*)** | • Painel exclusivo de **Visão do Guardião** (`/parental`).<br>• Vincula múltiplos Aventureiros pelo `username`.<br>• Aprova ou rejeita hábitos concluídos (`COMPLETED` / `REJECTED`).<br>• Cadastra recompensas na Lojinha de cada Aventureiro e confirma a entrega dos prêmios comprados.<br>• Atribui Missões personalizadas para seus Aventureiros e pode perdoar *Debuffs*. |

---

## ⚙️ 3. Mecânicas e Funcionalidades Principais

### ⚔️ 3.1. Motor de Hábitos e RPG
- **Tipos de Hábito:**
  - `GOOD` (**Hábito Bom**): Incrementa a sequência atual (**Streak 🔥**) e recompensa o jogador com XP e Moedas proporcionais à dificuldade.
  - `BAD` (**Hábito Ruim**): Zera o Streak do hábito e aplica penalidade conforme o perfil (`-10 XP / -10 Moedas` para `SOLO`, ou incremento no contador de `Debuff` para `ADVENTURER`).
- **Multiplicadores por Dificuldade:**
  - 🟢 `EASY` (**Fácil**): `+10 XP` e `+5 Moedas 🪙`
  - 🟡 `MEDIUM` (**Médio**): `+20 XP` e `+10 Moedas 🪙`
  - 🔴 `HARD` (**Difícil**): `+30 XP` e `+15 Moedas 🪙`
- **Progressão de Nível (*Level Up*):**
  - A meta de XP escala dinamicamente a cada nível: $\text{Meta de XP} = \text{Nível Atual} \times 1000$.
  - Ao atingir a meta, o nível é incrementado, o XP excedente é preservado e o **Modal Celebratório de Level Up** com efeito de confete é disparado reativamente.

### 🏪 3.2. Lojinha de Recompensas (`Shop`)
- Permite transformar as moedas virtuais ganhas com disciplina em prêmios do mundo real (ex.: *"1 Hora de Videogame"*, *"Pedir um iFood"*, *"Noite de Cinema"*).
- **Fluxo Solo (`SOLO`):** O próprio usuário cadastra seus prêmios, define o custo em moedas e realiza o resgate imediato (`DELIVERED`).
- **Fluxo Supervisionado (`ADVENTURER` ↔ `GUARDIAN`):** O Guardião abastece a loja do Aventureiro. Quando o Aventureiro compra um item, as moedas são debitadas e o pedido aparece na fila de **"🎁 Entregas Pendentes"** no painel do Guardião até ser marcado como entregue.

### 🎯 3.3. Missões Inteligentes (`Missions`)
- Agrupadas por periodicidade: **Diárias (`DAILY`)**, **Semanais (`WEEKLY`)** e **Mensais (`MONTHLY`)**.
- Podem ser vinculadas a **hábitos específicos** do usuário ou configuradas para avançar com **qualquer hábito bom concluído**.
- **Progresso Automático:**
  - Para o **Lobo Solitário**, o progresso (`currentSteps / totalSteps`) avança instantaneamente ao concluir o hábito.
  - Para o **Aventureiro supervisionado**, o progresso da missão aguarda a aprovação do hábito pelo Guardião.
- Ao atingir `100%` (`COMPLETED`), o botão **🎁 Resgatar Recompensa** é liberado, creditando o bônus de XP e Moedas no banco de dados.

### 🏆 3.4. Social & Leaderboard
- Painel de grupos de amigos, feed visual de atividades recentes e tabela de classificação (*Leaderboard*) baseada no XP acumulado no período.

---

## 🏗️ 4. Arquitetura do Sistema

O projeto adota uma arquitetura de **Monólito Modular** no backend seguindo o padrão **MVC**, combinada com uma SPA moderna em **Angular 19** baseada em **Standalone Components** e **Angular Signals** para gerenciamento de estado reativo.

```mermaid
flowchart LR
    subgraph Frontend ["Frontend (Angular 19 SPA)"]
        UI["Standalone Components"]
        Store["UserStoreService (Signals)"]
        JWTInt["JWT Interceptor"]
        UI <--> Store
        UI --> JWTInt
    end

    subgraph Backend ["Backend Local (Spring Boot 3.3 / Java 21)"]
        Sec["Spring Security + JWT Filter"]
        Controllers["REST Controllers (/api/v1)"]
        Services["Domain Services (Habit, Mission, Reward, Parental)"]
        Repos["Spring Data JPA Repositories"]
        Sec --> Controllers --> Services --> Repos
    end

    subgraph Cloud ["Ambiente Cloud (Vercel Serverless)"]
        VercelFn["Vercel Function (api/v1.mjs)"]
        NeonDB[("Neon PostgreSQL Serverless")]
        VercelFn --> NeonDB
    end

    subgraph LocalInfra ["Infraestrutura Local (Docker)"]
        PG[("PostgreSQL 16 (:5433)")]
        Redis[("Redis 7 (:6379)")]
    end

    JWTInt -- "localhost:4200 -> :8080" --> Sec
    Repos --> PG
    Services -.-> Redis
    JWTInt -- "evolutto.vercel.app" --> VercelFn
```

### Tecnologias Utilizadas

| Camada | Tecnologias |
| :--- | :--- |
| **Frontend** | Angular 19.2 (Standalone Components, Signals, Reactive Forms, Lazy Loading), TypeScript 5.7, CSS3 Glassmorphism Dark UI, Lucide Icons (`@ng-icons/lucide`), Capacitor Core |
| **Design System** | Storybook 10.6 (`@storybook/angular-vite`), Vitest |
| **Backend Local** | Java 21+ (compatível com JDK 24), Spring Boot 3.3.2, Spring Web, Spring Data JPA (Hibernate 6.5), Spring Security (Stateless + BCrypt), JJWT (`0.12.5`), Bean Validation |
| **Banco de Dados & Cache** | PostgreSQL 16 (Local via Docker / Cloud via **Neon PostgreSQL Serverless**), Redis 7 Alpine |
| **Cloud & Deploy** | Vercel (SPA Hosting + Vercel Serverless Functions em `api/v1.mjs` + Integração Nativa Neon Postgres) |

---

## 📂 5. Estrutura de Diretórios

```text
Evolutto/
├── backend/                                  # API REST Spring Boot (Java 21)
│   ├── docker-compose.yml                    # Containers PostgreSQL 16 (:5433) e Redis 7 (:6379)
│   ├── pom.xml                               # Dependências Maven e build Spring Boot
│   └── src/main/
│       ├── java/com/evolutto/backend/
│       │   ├── auth/                         # Login, Registro e DTOs de Autenticação
│       │   ├── config/                       # SecurityConfig, CorsConfig e GlobalExceptionHandler
│       │   ├── controllers/                  # HabitController, MissionController, RewardController, ParentalController
│       │   ├── domain/
│       │   │   ├── habit/                    # Entidades Habit, HabitLog, Enums, Repository e HabitService
│       │   │   ├── mission/                  # Entidades Mission, MissionType, MissionStatus e MissionService
│       │   │   ├── parental/                 # ParentalService e DTOs do fluxo Maker/Checker
│       │   │   ├── reward/                   # Entidades Reward, RewardPurchase e RewardService
│       │   │   └── user/                     # Entidade User, UserRole e UserRepository
│       │   └── security/                     # JwtService e JwtAuthenticationFilter
│       └── resources/
│           └── application.yml               # Configurações de porta, datasource JPA, Redis, JWT e CORS
│
├── frontend/                                 # Aplicação Angular 19
│   ├── .storybook/                           # Configuração do Storybook 10 com tema Dark do Evolutto
│   ├── api/
│   │   └── v1.mjs                            # Vercel Serverless Function conectada ao Neon PostgreSQL
│   ├── vercel.json                           # Configuração de build, rotas da API e fallback SPA na Vercel
│   └── src/
│       ├── app/
│       │   ├── core/                         # AuthService, Guards, Interceptors (JWT + Cloud), Models e UserStore (Signals)
│       │   ├── features/
│       │   │   ├── auth/                     # Telas de Login, Cadastro e Explicação de Perfis
│       │   │   ├── habits/                   # Lista de Hábitos, HabitCard e Modal de Criação/Edição
│       │   │   ├── missions/                 # Quadro de Missões, MissionCard e Modal com vínculo de Hábitos
│       │   │   ├── parental/                 # Dashboard do Guardião, Vínculo, Histórico e Entregas
│       │   │   ├── shop/                     # Lojinha de Recompensas, RewardCard e Modal de Recompensas
│       │   │   └── social/                   # Dashboard de Grupos e Leaderboard
│       │   └── shared/                       # Componentes globais: Toast, ConfirmModal, LevelUpModal, ProfileModal
│       └── stories/                          # Catálogo de Stories do Storybook (HabitCard, MissionCard, RewardCard, LevelUpModal)
│
└── docs/                                     # Documentações Arquiteturais, Modelagem SQL e Contratos de DTOs (PDF/MD)
```

---

## 🔌 6. Principais Endpoints da API REST (`/api/v1`)

Todas as rotas (exceto `/api/v1/auth/**`) exigem autenticação via header `Authorization: Bearer <jwt_token>`.

### 🔐 Autenticação (`/api/v1/auth`)
| Método | Rota | Descrição |
| :---: | :--- | :--- |
| `POST` | `/api/v1/auth/register` | Cria um novo usuário (`ADVENTURER`, `SOLO` ou `GUARDIAN`) e retorna o token JWT + perfil. |
| `POST` | `/api/v1/auth/login` | Autentica um usuário existente e retorna o token JWT + dados hidratados do perfil. |

### 📋 Hábitos (`/api/v1/habits`)
| Método | Rota | Descrição |
| :---: | :--- | :--- |
| `GET` | `/api/v1/habits` | Lista todos os hábitos ativos do usuário autenticado. |
| `POST` | `/api/v1/habits` | Cria um novo hábito (`GOOD` ou `BAD`, dificuldade `EASY`, `MEDIUM` ou `HARD`). |
| `PUT` | `/api/v1/habits/{id}` | Atualiza título, descrição, tipo ou dificuldade de um hábito. |
| `DELETE` | `/api/v1/habits/{id}` | Remove (soft-delete) um hábito do usuário. |
| `POST` | `/api/v1/habits/{id}/execute` | Executa o hábito, calculando XP, Moedas, Streak, Debuffs e avançando Missões (ou enviando para aprovação do Guardião). |

### 🏪 Lojinha e Recompensas (`/api/v1/rewards`)
| Método | Rota | Descrição |
| :---: | :--- | :--- |
| `GET` | `/api/v1/rewards/me` | Lista as recompensas disponíveis na lojinha do usuário (`SOLO` ou `ADVENTURER`). |
| `POST` | `/api/v1/rewards` | Cria uma recompensa (na própria loja para `SOLO`, ou na loja do Aventureiro para `GUARDIAN`). |
| `PUT` | `/api/v1/rewards/{rewardId}` | Atualiza título, descrição e custo de uma recompensa criada pelo usuário. |
| `DELETE` | `/api/v1/rewards/{rewardId}` | Remove uma recompensa da lojinha. |
| `POST` | `/api/v1/rewards/{rewardId}/buy` | Debita as moedas e registra o resgate (`DELIVERED` para `SOLO`, `PENDING_DELIVERY` para `ADVENTURER`). |
| `GET` | `/api/v1/rewards/pending` | Lista compras aguardando entrega na visão do Guardião. |
| `POST` | `/api/v1/rewards/purchases/{purchaseId}/deliver` | Marca um prêmio comprado pelo Aventureiro como entregue (`DELIVERED`). |

### 🎯 Missões (`/api/v1/missions`)
| Método | Rota | Descrição |
| :---: | :--- | :--- |
| `GET` | `/api/v1/missions/me` | Lista todas as missões ativas/concluídas/resgatadas do usuário. |
| `POST` | `/api/v1/missions` | Cria uma missão (`DAILY`, `WEEKLY`, `MONTHLY`) vinculada a hábitos específicos ou gerais. |
| `PUT` | `/api/v1/missions/{missionId}` | Edita os parâmetros e metas de uma missão. |
| `DELETE` | `/api/v1/missions/{missionId}` | Exclui uma missão. |
| `POST` | `/api/v1/missions/{missionId}/claim` | Resgata o prêmio de uma missão `COMPLETED`, creditando XP e Moedas no banco de dados. |

### 🛡️ Controle Parental (`/api/v1/parental`)
| Método | Rota | Descrição |
| :---: | :--- | :--- |
| `POST` | `/api/v1/parental/link` | Vincula um usuário `ADVENTURER` à conta do `GUARDIAN` através do `username`. |
| `GET` | `/api/v1/parental/adventurers` | Lista todos os Aventureiros supervisionados pelo Guardião com seus status de XP, Nível, Moedas e Debuffs. |
| `GET` | `/api/v1/parental/adventurer/{id}/logs` | Retorna as últimas 10 execuções de hábitos do Aventureiro. |
| `GET` | `/api/v1/parental/adventurer/{id}/habits` | Lista os hábitos bons ativos do Aventureiro para vinculação de missões pelo Guardião. |
| `POST` | `/api/v1/parental/review/{logId}?approved=true\|false` | Aprova (liberando XP, Moedas e progresso de Missões) ou rejeita uma execução pendente. |
| `POST` | `/api/v1/parental/adventurer/{id}/pardon` | Perdoa e zera o contador de penalidades (*Debuffs*) do Aventureiro. |

---

## 🚀 7. Como Executar o Projeto Localmente

### Pré-requisitos
- **Node.js** `v20+` e **npm**
- **Java JDK** `21+` (compatível com JDK 21 a 24)
- **Apache Maven** `3.9+`
- **Docker** e **Docker Compose** (Docker Desktop)

### Passo 1: Subir o Banco de Dados e o Redis (Docker)
Na pasta `backend/`, inicie os containers do PostgreSQL (mapeado na porta `5433`) e do Redis (porta `6379`):

```bash
cd backend
docker compose up -d
```

### Passo 2: Iniciar a API Backend (Spring Boot)
Ainda dentro do diretório `backend/`, execute a aplicação Spring Boot via Maven:

```bash
mvn spring-boot:run
```
> A API estará disponível em `http://localhost:8080`. O Hibernate (`ddl-auto: update`) criará automaticamente todas as tabelas no banco `evolutto_db`.

### Passo 3: Iniciar o Frontend (Angular 19)
Em um novo terminal, acesse a pasta `frontend/`, instale as dependências e inicie o servidor de desenvolvimento:

```bash
cd frontend
npm install --legacy-peer-deps
npm start
```
> Acesse a aplicação no navegador em **`http://localhost:4200`**.

---

## 🎨 8. Catálogo Visual de Componentes (Storybook)

O projeto conta com o **Storybook 10** configurado com o tema Dark e os ícones do **Evolutto** para visualização e documentação isolada dos componentes (`HabitCard`, `MissionCard`, `RewardCard`, `LevelUpModal`).

Para iniciar o Storybook localmente:

```bash
cd frontend
npm run storybook
```
> O catálogo abrirá em **`http://localhost:6006`**.

---

## ☁️ 9. Deploy em Nuvem (Vercel + Neon PostgreSQL)

O projeto está configurado para execução serverless com custo zero na **Vercel**, utilizando:
1. **Frontend Angular (`dist/frontend/browser`):** Servido via CDN global da Vercel com suporte a rotas SPA configurado em [`frontend/vercel.json`](./frontend/vercel.json).
2. **Serverless API ([`frontend/api/v1.mjs`](./frontend/api/v1.mjs)):** Função serverless Node.js conectada via `@neondatabase/serverless` ao banco **Neon PostgreSQL (`evolutto-db`)**, permitindo que múltiplos usuários em dispositivos diferentes utilizem o sistema e o vínculo parental em tempo real.

Para realizar um novo deploy para produção via Vercel CLI:

```bash
cd frontend
npx vercel deploy --prod
```

---

## 📚 10. Documentação Técnica Complementar

Na pasta [`docs/`](./docs) estão disponíveis os documentos originais de especificação do projeto:
- 📄 [`Evolutto_Documentacao.pdf`](./docs/Evolutto_Documentacao.pdf) — Documentação Arquitetural e Esquema de Banco de Dados SQL.
- 📄 [`Evolutto_Arquitetura_Requisitos.pdf`](./docs/Evolutto_Arquitetura_Requisitos.pdf) — Regras de Negócio, Mecânicas de Jogo e Requisitos.
- 📄 [`Evolutto_API_DTOs.pdf`](./docs/Evolutto_API_DTOs.pdf) — Contratos da API REST e Mapeamento de DTOs (Java Records & TypeScript Interfaces).
- 📄 [`Evolutto_Angular_Arquitetura.pdf`](./docs/Evolutto_Angular_Arquitetura.pdf) — Estrutura de Diretórios Angular e Gestão de Estado com Signals.

---

<div align="center">
  Desenvolvido por <strong>Allan Victor Rodrigues Souza</strong> 🚀
</div>
