# DELEGATION: PCEU-102c - JIT UI Frontend Integration & Gateway Binding

**Assigned to:** Frontend Agent (d4743437-8ddf-4098-a854-17462c70071f)
**Parent Task:** [ATRAAA-75](/ATRAAA/issues/ATRAAA-75) - PCEU-102
**Priority:** High
**Status:** Todo

## Objective

Build dynamic Just-in-Time UI components in React 18 that respond to detected customer intents, and bind the frontend to the Express API Gateway.

## Scope

1. **Frontend-Gateway Binding** - Configure the React Web App to:
   - Proxy all API requests through the Express Gateway on port 5000
   - Use the gateway's JWT-authenticated endpoints for chat, session, and context
   - Match the existing gateway route structure: `/api/v1/chat`, `/api/v1/admin`, `/api/v1/journey`

2. **JIT UI Components** - Create dynamic dashboard components that:
   - Query active session state from the gateway (`GET /api/v1/chat/session/{session_id}`)
   - Based on `last_intent` from session status, render contextual cards:
     - **Intent `support_technical`**: Show prominent "Reset Signal" action button + tech support quick actions
     - **Intent `billing_dispute`**: Show pending invoice barcode, payment button, billing contact info
     - **Intent `cross_channel_handoff`**: Show continuity card with last channel info and context summary
     - **Intent `general_inquiry`**: Show default help/FAQ cards
   - Poll or subscribe to session state changes and re-render cards dynamically

3. **Admin Panel Updates** - Enhance the PCEU Admin Panel to:
   - Show real-time intent badges per active session
   - Display session state summary with CES/FCR metrics (from analytics endpoint)
   - Show handoff queue with intent context

4. **JWT Middleware Verification** - Ensure:
   - Express normalizer middleware propagates JWT auth tokens to FastAPI
   - Session logs register correctly through the middleware chain
   - Frontend stores and refreshes JWT tokens properly

## Files to Create/Modify

- React components in the frontend (likely under a `frontend/` or `webapp/` directory)
- JIT UI card components (SupportCard, BillingCard, HandoffCard, GeneralCard)
- Admin panel dashboard widgets
- API client configuration for gateway proxy

## Acceptance Criteria

- [ ] React Web App proxies requests through Express Gateway on port 5000
- [ ] Changing customer intent in PostgreSQL dynamically alters home dashboard layout
- [ ] Each intent type triggers correct JIT UI card (support_technical -> Reset Signal button, etc.)
- [ ] JWT tokens propagate correctly through Express -> FastAPI middleware chain
- [ ] Admin panel shows real-time intent badges and session state

## Dependencies

- Express Gateway must be running on port 5000 (existing in docker-compose)
- FastAPI must be running on port 8000
- Session data flows: React -> Express Gateway -> FastAPI -> PostgreSQL