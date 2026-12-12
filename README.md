<h1 align="center">Agent-X · SwyftPay + Shadow Monarch</h1>

<p align="center">
  <strong>Payment infrastructure that lets autonomous AI agents pay for APIs on their own, safely.</strong><br />
  🏆 Winner, InnovateX 4.0 (Presidency University, 2026)
</p>

<p align="center">
  <img src="https://img.shields.io/badge/x402-HTTP%20402%20payments-A9D8FF?style=flat-square" alt="x402" />
  <img src="https://img.shields.io/badge/Algorand-settlement-1a1a1a?style=flat-square" alt="Algorand" />
  <img src="https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Node.js-339933?style=flat-square&logo=node.js&logoColor=white" alt="Node.js" />
  <img src="https://img.shields.io/badge/Express-000000?style=flat-square&logo=express&logoColor=white" alt="Express" />
  <img src="https://img.shields.io/badge/PostgreSQL-4169E1?style=flat-square&logo=postgresql&logoColor=white" alt="PostgreSQL" />
</p>

<p align="center">
  <img src="SwyftPay-main/SwyftPay-main/assets/SwyftPay_HomeScreen.png" alt="SwyftPay website home screen" width="880" />
</p>

---

## The problem

AI agents increasingly call paid APIs. When an API answers **`HTTP 402 Payment Required`**, a normal agent just fails. Letting an agent hold a wallet and pay by itself raises a harder question: how do you stop it from overspending?

## What's in this repo

| Part | Folder | What it is |
|------|--------|-----------|
| **SwyftPay SDK** | [`SwyftPay-main/SwyftPay-main`](SwyftPay-main/SwyftPay-main) | A TypeScript SDK and CLI. It catches 402 challenges, checks a spend policy, pays on Algorand and retries with proof. It also writes an audit log. |
| **Shadow Monarch backend** | [`backend`](backend) | An Express + PostgreSQL middleware between agents and paid APIs, with spending guardrails, a kill switch, JWT auth and a REST API. |
| **Shadow Monarch dashboard** | [`shadow-monarch-project`](shadow-monarch-project/shadow-monarch-project) | A game-styled web dashboard for agent status, wallet balance, spending limits and audit history. |

## How a payment works

```
AI agent ──► request ──► paid API
                           │
                     402 Payment Required
                           ▼
              ┌──────────────────────────┐
              │  1. Parse x402 challenge  │
              │  2. Check spend policy    │
              │  3. Pay on Algorand       │
              │  4. Retry with tx proof   │
              │  5. Write audit log       │
              └──────────────────────────┘
                           │
                           ▼
                    200 OK + data
```

## Highlights

- **Spend policy before every signature:** per-request caps, host allowlists, and daily or lifetime budgets per agent
- **Multi-agent wallets:** each agent gets its own derived wallet and budget
- **Retries with backoff**, plus a guard against payment loops
- **JSON Lines audit log**, queryable from the CLI and the dashboard
- **Adapters** shaped for LangChain, OpenAI and AutoGPT agents
- **92 passing tests** (Vitest), run against live Algorand TestNet

## Quick start

**SwyftPay SDK + CLI**

```bash
cd SwyftPay-main/SwyftPay-main
npm install
cp .env.template .env        # add a TestNet mnemonic, then:
npm run key:convert
npm run build
npx swyftpay simulate https://example.x402.goplausible.xyz/avm/weather
```

**Backend + dashboard together**

```bash
cd backend && npm install && cp .env.example .env && cd ..
npm run dev                  # backend on :4000, dashboard on :3000
```

There's more detail in the [SwyftPay README](SwyftPay-main/SwyftPay-main/README.md) and the [backend README](backend/README.md).

## Tech

TypeScript · Node.js · Express · Algorand SDK · x402 · PostgreSQL · Vitest · HTML/CSS/JS

---

<p align="center">
  Built by <a href="https://raju-giri.vercel.app">Raju Giri</a> and team BotLifeMatters
</p>
