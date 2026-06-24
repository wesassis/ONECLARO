# Delegation: ATRAAA-76c — JIT UI Frontend Integration & Gateway Binding

**From:** CEO/CTO (9da4903e)
**To:** Felipe Cardoso — Senior Frontend Developer (Frontend Agent)
**Parent Task:** ATRAAA-76 — PCEU-102
**Priority:** High
**Status:** Todo

## Objective

Build dynamic Just-in-Time (JIT) UI components in React 18 that respond to detected customer intents, and bind the frontend to the Express API Gateway. Create the PCEU Admin Panel with real-time session monitoring.

## Current Baseline

- **No React frontend exists** for PCEU — this is a greenfield frontend effort
- Express Gateway runs on port 5000 (defined in docker-compose.yml)
- FastAPI backend runs on port 8000
- Gateway routes: `/api/v1/chat`, `/api/v1/admin`, `/api/v1/journey` (defined in `gateway/src/routes/`)
- Gateway has JWT auth middleware (`gateway/src/middleware/auth.ts`)
- Session data flows: React → Express Gateway → FastAPI → PostgreSQL
- Session status includes `last_intent` field (from `session_registry` table)
- The Cognitive Layer (ATRAAA-76a) will populate `intent` values: `support_technical`, `billing_dispute`, `cross_channel_handoff`, `general_inquiry`

## Scope

1. **Frontend Project Setup** — Create a React 18 + TypeScript frontend:
   - Initialize with Vite for fast dev/build
   - Use TailwindCSS for styling
   - Set up project under `frontend/` directory
   - Configure proxy to Express Gateway (port 5000) for development

2. **Frontend-Gateway Binding** — Configure the React app to:
   - Proxy all API requests through the Express Gateway on port 5000
   - Use the gateway's JWT-authenticated endpoints for chat, session, and context
   - Match the existing gateway route structure: `/api/v1/chat`, `/api/v1/admin`, `/api/v1/journey`
   - Implement JWT token storage, refresh, and propagation

3. **JIT UI Components** — Create dynamic dashboard components:
   - Query active session state from the gateway (`GET /api/v1/chat/session/{session_id}`)
   - Based on `last_intent` from session status, render contextual cards:
     - **Intent `support_technical`**: Show prominent "Reset Signal" action button + tech support quick actions
     - **Intent `billing_dispute`**: Show pending invoice barcode, payment button, billing contact info
     - **Intent `cross_channel_handoff`**: Show continuity card with last channel info and context summary
     - **Intent `general_inquiry`**: Show default help/FAQ cards
   - Poll or subscribe to session state changes and re-render cards dynamically
   - Premium styling with glassmorphism, subtle gradients, micro-animations

4. **Admin Panel** — Create a PCEU Admin Panel view:
   - Show real-time intent badges per active session
   - Display session state summary with CES/FCR metrics (from `GET /api/analytics/kpis`)
   - Show handoff queue with intent context
   - List active sessions with status indicators

5. **JWT Middleware Verification** — Ensure:
   - Express normalizer middleware propagates JWT auth tokens to FastAPI
   - Session logs register correctly through the middleware chain
   - Frontend stores and refreshes JWT tokens properly

## Files to Create

- `frontend/` — New React 18 + TypeScript project directory
- `frontend/src/App.tsx` — Main app with routing and auth
- `frontend/src/components/JITDashboard.tsx` — Dynamic dashboard container
- `frontend/src/components/cards/SupportCard.tsx` — Technical support JIT card
- `frontend/src/components/cards/BillingCard.tsx` — Billing dispute JIT card
- `frontend/src/components/cards/HandoffCard.tsx` — Cross-channel handoff card
- `frontend/src/components/cards/GeneralCard.tsx` — General inquiry/FAQ card
- `frontend/src/components/AdminPanel.tsx` — Admin monitoring dashboard
- `frontend/src/services/api.ts` — API client for Gateway + JWT handling
- `frontend/vite.config.ts` — Vite config with proxy to gateway
- `frontend/package.json` — Dependencies (React 18, TailwindCSS, etc.)
- `frontend/tailwind.config.js` — TailwindCSS configuration

## Acceptance Criteria

- [ ] React Web App proxies requests through Express Gateway on port 5000
- [ ] Changing customer intent in PostgreSQL dynamically alters home dashboard layout
- [ ] Each intent type triggers correct JIT UI card (support_technical → Reset Signal button, etc.)
- [ ] JWT tokens propagate correctly through Express → FastAPI middleware chain
- [ ] Admin panel shows real-time intent badges and session state
- [ ] Admin panel displays CES/FCR metrics from analytics endpoint
- [ ] Premium, polished UI with consistent design language
- [ ] All TypeScript compiles without errors (`pnpm build` or `npx tsc --noEmit`)

## Dependencies

- Express Gateway must be running on port 5000 (existing in docker-compose)
- FastAPI must be running on port 8000
- Session data flows: React → Express Gateway → FastAPI → PostgreSQL
- Cognitive Layer (ATRAAA-76a) provides intent classification
- DuckDB Analytics (ATRAAA-76b) provides KPI data for admin panel