# Shadow Monarch — Agent-X Backend
### BotLifeMatters | Mini-SIH 2026 | Problem Statement: MSIH25068

Middleware between AI agents and paid APIs — implementing the **x402 Protocol** on **Algorand**.

---

## Architecture

```
AI Agent (LangChain)
      │
      ▼
┌─────────────────────────────────────────────────┐
│          Agent-X Middleware (this backend)       │
│                                                  │
│  1. Forward request to paid API                  │
│  2. Detect HTTP 402 – Payment Required           │
│  3. Extract payment details (x402 standard)      │
│  4. Check Spending Guardrails                    │
│  5. Execute micro-payment via Algorand SDK       │
│  6. Re-submit with Transaction ID as proof       │
│  7. Return API response + audit log entry        │
└─────────────────────────────────────────────────┘
      │
      ▼
Paid API (returns real data)
```

---

## Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Configure environment
cp .env.example .env
# Edit .env — set JWT_SECRET, ALGO_AGENT_MNEMONIC, etc.

# 3. Set up database (PostgreSQL)
psql -U postgres -d shadow_monarch -f schema.sql

# 4. Start dev server
npm run dev

# 5. Test health endpoint
curl http://localhost:4000/api/health
```

---

## API Reference

### Auth
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/auth/puter` | Exchange Puter session for JWT |
| POST | `/api/auth/refresh` | Refresh access token |
| POST | `/api/auth/logout` | Invalidate refresh token |
| GET  | `/api/auth/me` | Current user info |

### Agent (Core x402 Middleware)
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/agent/request` | Proxy an agent API call (handles 402 auto-pay) |
| GET  | `/api/agent/status` | Agent status + spending stats |

### Wallet
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/wallet/balance/:address` | Fetch ALGO balance |
| GET | `/api/wallet/agent-address` | Agent wallet public address |
| GET | `/api/wallet/history/:address` | Transaction history |
| POST | `/api/wallet/verify-tx` | Verify a transaction on-chain |

### Payment
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/payment/send` | Manual payment trigger |
| GET  | `/api/payment/status/:txId` | Transaction status + audit trail |

### Guardrails
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET   | `/api/guardrails/stats` | Current spending stats |
| GET   | `/api/guardrails/policy` | View current policy |
| PATCH | `/api/guardrails/policy` | Update spending limits |
| POST  | `/api/guardrails/kill-switch` | Activate/deactivate agent |

### Audit
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/audit/logs` | Query audit log |
| GET | `/api/audit/payment/:txId` | Payment-specific trail |
| GET | `/api/audit/requests` | Recent HTTP request log |

### Dashboard
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/dashboard/profile` | Dashboard card data |
| GET | `/api/dashboard/finance` | Financial Nexus data |
| GET | `/api/dashboard/overview` | Lightweight status summary |

---

## Frontend Integration

In `login.html`, after `puter.auth.signIn()` succeeds:
```js
const puterUser = await puter.auth.getUser();
const response = await fetch('http://localhost:4000/api/auth/puter', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    puterToken: puterUser.token,
    username: puterUser.username,
    puterUserId: puterUser.uuid,
  }),
});
const { accessToken, refreshToken } = await response.json();
localStorage.setItem('sm_token', accessToken);
```

Then attach JWT to all protected calls:
```js
fetch('http://localhost:4000/api/dashboard/finance', {
  headers: { 'Authorization': `Bearer ${localStorage.getItem('sm_token')}` }
});
```

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Runtime | Node.js 18+ |
| Framework | Express.js |
| Blockchain | Algorand SDK v2 |
| Payment Protocol | x402 (HTTP 402) |
| Auth | JWT + Puter OAuth |
| Database | PostgreSQL |
| Caching | Redis |
| Agent Integration | LangChain |
| Security | Helmet, CORS, Rate Limiting |

---

## Security Notes

- **Never commit** `ALGO_AGENT_MNEMONIC` to version control
- Use environment secrets manager in production (AWS Secrets Manager, Vault)
- Enable HTTPS in production (TLS termination at reverse proxy)
- Set `CORS_ORIGIN` to your exact frontend URL, not `*`
- Guardrails run on **every** payment — they cannot be bypassed via the API
