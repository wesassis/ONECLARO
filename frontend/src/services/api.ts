const GATEWAY_BASE = '/api/v1';
const BACKEND_BASE = 'http://localhost:8000';

interface SessionStatus {
  session_id: string;
  active: boolean;
  channel: string;
  current_intent: string | null;
  handoff_pending: boolean;
  context: Record<string, unknown>;
  last_activity: string;
  ai_summary?: string | null;
  active_ticket?: {
    id: string;
    subject: string;
    status: string;
    priority: string;
    created_at: string;
    updated_at: string;
  } | null;
}

interface KPIData {
  ces: { value: number; timestamp: string; sample_size: number };
  fcr: { value: number; timestamp: string; sample_size: number };
  consistency_score: { value: number; timestamp: string; sample_size: number };
  nps: { value: number; timestamp: string; sample_size: number };
  cost_per_contact: { value: number; timestamp: string; sample_size: number };
  ttm: { value: number; timestamp: string; sample_size: number };
}

interface ChatMessage {
  session_id: string;
  reply: string;
  confidence: number;
  intent_used: string;
  context_updated: Record<string, unknown>;
  handoff_required: boolean;
  handoff_reason: string | null;
}

const PRESENTATION_SESSION = 'session-live';
const PRESENTATION_STORAGE_KEY = 'clara-presentation-session';
const PRESENTATION_PORTAL_REQUEST_KEY = 'clara-presentation-open-portal';
const PRESENTATION_PLAN_KEY = 'clara-presentation-plan-activated';

interface PresentationState {
  stage: number;
  channel: string;
  history: ChatHistoryEntry[];
  journeyStatus: 'pending_plan_change' | 'completed_plan_change';
}

const PRESENTATION_CUSTOMER = {
  name: 'Carlos',
  plan: 'Claro Fibra 1GB',
  promotionalPrice: 119.90,
};

const presentationPrice = () => PRESENTATION_CUSTOMER.promotionalPrice.toFixed(2).replace('.', ',');
const presentationPortalGreeting = () => `Olá, ${PRESENTATION_CUSTOMER.name}! Vi que você concluiu o upgrade para o ${PRESENTATION_CUSTOMER.plan} agora há pouco no WhatsApp. Já configurei seu novo plano aqui no sistema com a condição promocional (R$ ${presentationPrice()}/mês).`;

function migratePresentationHistory(history: ChatHistoryEntry[]): ChatHistoryEntry[] {
  return history.map((entry) => {
    if (entry.channel === 'web' && entry.role === 'assistant' && (
      entry.content.includes('Posso finalizar a ativação por aqui?') ||
      entry.content.includes('veio do WhatsApp para concluir a mudança') ||
      entry.content.includes('acabou de concluir a mudança')
    )) {
      return { ...entry, content: presentationPortalGreeting(), intent: 'cross_channel_handoff' };
    }
    if (entry.channel === 'web' && entry.role === 'user' && (
      entry.content.includes('Sim, pode finalizar a ativação') ||
      entry.content.includes('Não, era só isso mesmo. A nova velocidade')
    )) {
      return { ...entry, content: 'Perfeito. A nova velocidade já está funcionando? Preciso subir aqueles vídeos hoje.' };
    }
    if (entry.channel === 'web' && entry.role === 'assistant' && (
      entry.content.includes('Tudo certo, Carlos. O Claro Fibra 1GB foi ativado') ||
      entry.content.includes('velocidade de 1GB está 100% liberada. Qualquer outra dúvida')
    )) {
      return { ...entry, content: 'Sim! Seu modem já foi atualizado remotamente e o sinal de 1 Giga está 100% liberado. Como você mencionou no WhatsApp que trabalha com edição de vídeo, otimizei a sua rede para priorizar a estabilidade de upload de grandes arquivos. Posso te ajudar com mais alguma coisa?' };
    }
    return entry;
  });
}

function presentationState(): PresentationState {
  try {
    const stored = localStorage.getItem(PRESENTATION_STORAGE_KEY);
    if (stored) {
      const parsed = JSON.parse(stored) as Partial<PresentationState>;
      return {
        stage: parsed.stage || 0,
        channel: parsed.channel || 'web',
        history: migratePresentationHistory(parsed.history || []),
        journeyStatus: parsed.journeyStatus || (Number(parsed.stage || 0) >= 3 ? 'completed_plan_change' : 'pending_plan_change'),
      };
    }
  } catch {
    // Use the clean presentation state when browser storage is unavailable.
  }
  return { stage: 0, channel: 'web', history: [], journeyStatus: 'pending_plan_change' };
}

function savePresentationState(state: PresentationState) {
  localStorage.setItem(PRESENTATION_STORAGE_KEY, JSON.stringify(state));
}

function presentationSession(state: PresentationState): SessionStatus {
  const lastUser = [...state.history].reverse().find((entry) => entry.role === 'user');
  return {
    session_id: PRESENTATION_SESSION,
    active: true,
    channel: state.channel,
    current_intent: lastUser?.intent || null,
    handoff_pending: false,
    context: {
      plan: state.journeyStatus === 'completed_plan_change' ? PRESENTATION_CUSTOMER.plan : 'Claro Fibra 500MB',
      tenure: '38 meses',
      demo_mode: true,
      demo_stage: state.stage,
      journeyStatus: state.journeyStatus,
      history: state.history,
      ...(state.stage >= 3 ? { recommended_plan: PRESENTATION_CUSTOMER.plan, promotional_price: PRESENTATION_CUSTOMER.promotionalPrice } : {}),
    },
    last_activity: new Date().toISOString(),
    ai_summary: 'Carlos concluiu upgrade para Claro Fibra 1GB (R$ 119,90/mês). Rede otimizada para upload de edição de vídeo. Jornada WhatsApp ➔ Portal sem repetição de dados.',
    active_ticket: null,
  };
}

function presentationReply(content: string, channel: string, state: PresentationState): { reply: string; stage: number; intent: string } {
  const lower = content.toLowerCase();
  if (state.stage === 0) {
    return {
      reply: 'Entendi, Carlos. Internet lenta atrapalha mesmo. Já analisei sua conexão Claro Fibra 500MB e encontrei um padrão importante: o consumo de upload e download está muito elevado. Você tem utilizado a conexão para arquivos grandes ou atividades que exigem bastante velocidade?',
      stage: 2,
      intent: 'support_technical',
    };
  }
  if (state.stage === 1) {
    return {
      reply: 'Entendi, Carlos. Já analisei sua conexão e encontrei um consumo elevado de upload e download. Você tem utilizado a conexão para arquivos grandes ou atividades que exigem bastante velocidade?',
      stage: 2,
      intent: 'support_technical',
    };
  }
  if (state.stage === 2 && /arquivo|vídeo|video|edição|edicao|trabalho/.test(lower)) {
    return {
      reply: 'Agora faz sentido, Carlos. Grandes arquivos de edição de vídeo exigem bastante upload e download. Para esse perfil, encontrei uma oferta: Claro Fibra 1GB por R$ 119,90 nos próximos 12 meses, com instalação gratuita. Quer mudar de plano?',
      stage: 3,
      intent: 'plan_change',
    };
  }
  if (state.stage === 2) {
    return {
      reply: 'Entendi. Você utiliza a conexão para trabalho ou para arquivos grandes? Quero relacionar o consumo ao seu perfil antes de recomendar um plano.',
      stage: 2,
      intent: 'support_technical',
    };
  }
  if (state.stage === 3 && channel === 'whatsapp') {
    return {
      reply: `Perfeito, ${PRESENTATION_CUSTOMER.name}! A mudança para o ${PRESENTATION_CUSTOMER.plan} foi concluída pelo WhatsApp com a condição promocional de R$ ${presentationPrice()} por 12 meses. A ativação já está confirmada no sistema.`,
      stage: 4,
      intent: 'plan_change',
    };
  }
  if (state.stage === 4 && channel === 'web') {
    return {
      reply: presentationPortalGreeting(),
      stage: 5,
      intent: 'cross_channel_handoff',
    };
  }
  if (state.stage === 5) {
    return {
      reply: 'Sim! Seu modem já foi atualizado remotamente e o sinal de 1 Giga está 100% liberado. Como você mencionou no WhatsApp que trabalha com edição de vídeo, otimizei a sua rede para priorizar a estabilidade de upload de grandes arquivos. Posso te ajudar com mais alguma coisa?',
      stage: 6,
      intent: 'plan_change',
    };
  }
  if (state.stage === 6) {
    return {
      reply: 'Imagina, Carlos! Seus projetos vão subir rapidinho agora. Qualquer coisa, a nossa conversa continua por aqui ou lá no WhatsApp. Bom trabalho!',
      stage: 7,
      intent: 'cross_channel_handoff',
    };
  }
  return {
    reply: 'A jornada do Carlos foi concluída. O contexto continua disponível para consulta no Portal e na visão Demo.',
    stage: state.stage,
    intent: 'plan_change',
  };
}

export function continuePresentationInPortal(sessionId: string): boolean {
  if (sessionId !== PRESENTATION_SESSION) return false;
  if (localStorage.getItem(PRESENTATION_PORTAL_REQUEST_KEY) !== 'true') return false;
  const state = presentationState();
  if (state.stage !== 4 || state.history.some((entry) => entry.channel === 'web')) return false;
  const now = new Date().toISOString();
  state.history.push({
    id: `presentation-portal-${Date.now()}`,
    session_id: sessionId,
    role: 'assistant',
    content: presentationPortalGreeting(),
    channel: 'web',
    intent: 'cross_channel_handoff',
    created_at: now,
  });
  savePresentationState({ stage: 5, channel: 'web', history: state.history, journeyStatus: 'completed_plan_change' });
  activatePresentationPlan();
  localStorage.removeItem(PRESENTATION_PORTAL_REQUEST_KEY);
  return true;
}

export function requestPresentationPortal() {
  localStorage.setItem(PRESENTATION_PORTAL_REQUEST_KEY, 'true');
  window.dispatchEvent(new Event('clara:presentation-portal-requested'));
}

export function isPresentationPlanActivated(): boolean {
  return localStorage.getItem(PRESENTATION_PLAN_KEY) === 'true';
}

export function getPresentationStage(): number {
  try {
    const stored = localStorage.getItem(PRESENTATION_STORAGE_KEY);
    return stored ? Number((JSON.parse(stored) as { stage?: number }).stage || 0) : 0;
  } catch {
    return 0;
  }
}

export function activatePresentationPlan() {
  localStorage.setItem(PRESENTATION_PLAN_KEY, 'true');
  window.dispatchEvent(new Event('clara:presentation-plan-activated'));
}

export function setToken(token: string) {
  localStorage.setItem('pceu_jwt', token);
}

export function clearToken() {
  localStorage.removeItem('pceu_jwt');
}

function getToken(): string | null {
  return localStorage.getItem('pceu_jwt');
}

let loginPromise: Promise<string | null> | null = null;

export async function ensureToken(): Promise<string | null> {
  const stored = getToken();
  if (stored) return stored;

  if (!loginPromise) {
    loginPromise = (async () => {
      try {
        const res = await fetch(`${GATEWAY_BASE}/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: 'admin@pceu.com', password: 'admin123' }),
        });
        if (!res.ok) return null;
        const data = await res.json();
        const token = data?.data?.token ?? data?.token ?? null;
        if (token) {
          setToken(token);
          return token;
        }
        return null;
      } catch {
        return null;
      } finally {
        loginPromise = null;
      }
    })();
  }
  return loginPromise;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const doRequest = (token: string | null): Promise<Response> => {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string>),
    };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    return fetch(`${GATEWAY_BASE}${path}`, { ...options, headers });
  };

  let token = getToken();
  let res = await doRequest(token);

  // Self-heal: on 401, force re-login once and retry (covers stale/expired tokens)
  if (res.status === 401) {
    clearToken();
    token = await ensureToken();
    if (token) {
      res = await doRequest(token);
    }
  }

  if (!res.ok) {
    throw new Error(`API error ${res.status}: ${res.statusText}`);
  }
  const json = await res.json();
  if (json && typeof json === 'object' && 'success' in json && 'data' in json) {
    return json.data as T;
  }
  return json as T;
}

export async function getSession(sessionId: string): Promise<SessionStatus> {
  if (sessionId === PRESENTATION_SESSION) {
    return presentationSession(presentationState());
  }
  // Try gateway first, fall back to backend directly
  try {
    return await gatewayGetSession(sessionId);
  } catch {
    return await backendGetSession(sessionId);
  }
}

async function gatewayGetSession(sessionId: string): Promise<SessionStatus> {
  interface GatewaySession {
    sessionId: string;
    active: boolean;
    channel: string;
    currentIntent?: string | null;
    handoffPending: boolean;
    context?: Record<string, unknown>;
    lastActivity: string;
    aiSummary?: string | null;
    activeTicket?: any;
  }
  const data = await request<GatewaySession>(`/chat/session/${sessionId}`);
  return {
    session_id: data.sessionId,
    active: data.active,
    channel: data.channel,
    current_intent: data.currentIntent || null,
    handoff_pending: data.handoffPending,
    context: data.context || {},
    last_activity: data.lastActivity,
    ai_summary: data.aiSummary || null,
    active_ticket: data.activeTicket || null,
  };
}

async function backendGetSession(sessionId: string): Promise<SessionStatus> {
  const res = await fetch(`${BACKEND_BASE}/v1/session/${sessionId}`);
  if (!res.ok) throw new Error(`Backend error ${res.status}`);
  const data = await res.json();
  return {
    session_id: data.session_id,
    active: data.active,
    channel: data.channel,
    current_intent: data.current_intent,
    handoff_pending: data.handoff_pending,
    context: data.context || {},
    last_activity: data.last_activity,
    ai_summary: data.ai_summary || null,
    active_ticket: data.active_ticket || null,
  };
}

export async function sendMessage(
  sessionId: string,
  channel: string,
  content: string,
  metadata?: Record<string, unknown>,
): Promise<ChatMessage> {
  interface BackendChatResponse {
    session_id?: string;
    sessionId?: string;
    reply: string;
    confidence: number;
    intent_used?: string;
    intent?: string;
    context_updated?: Record<string, unknown>;
    handoff_required?: boolean;
    handoffRequired?: boolean;
    handoff_reason?: string | null;
    handoffReason?: string | null;
  }

  // 1. Send to real FastAPI Backend (Postgres + Guardrails + Qwen/OpenRouter + ELSE fallback)
  try {
    const res = await fetch(`${BACKEND_BASE}/v1/chat/message`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ session_id: sessionId, channel, content, metadata: metadata || {} }),
    });
    if (res.ok) {
      const data = (await res.json()) as BackendChatResponse;
      return {
        session_id: data.session_id || data.sessionId || sessionId,
        reply: data.reply,
        confidence: data.confidence,
        intent_used: data.intent_used || data.intent || 'general_inquiry',
        context_updated: data.context_updated || {},
        handoff_required: Boolean(data.handoff_required ?? data.handoffRequired),
        handoff_reason: data.handoff_reason || data.handoffReason || null,
      };
    }
  } catch (err) {
    console.warn("Backend chat unavailable, attempting gateway request:", err);
  }

  // 2. Gateway API Fallback
  try {
    interface GatewayMessageResponse {
      sessionId: string;
      reply: string;
      confidence: number;
      intent: string;
      handoffRequired: boolean;
      handoffReason?: string | null;
    }
    const data = await request<GatewayMessageResponse>('/chat/message', {
      method: 'POST',
      body: JSON.stringify({ session_id: sessionId, channel, content, metadata }),
    });
    return {
      session_id: data.sessionId,
      reply: data.reply,
      confidence: data.confidence,
      intent_used: data.intent,
      context_updated: {},
      handoff_required: data.handoffRequired,
      handoff_reason: data.handoffReason || null,
    };
  } catch {
    // 3. Resilient offline fallback if servers are disconnected
    const state = presentationState();
    const result = presentationReply(content, channel, state);
    const now = new Date().toISOString();
    const userEntry: ChatHistoryEntry = {
      id: `fallback-user-${Date.now()}`,
      session_id: sessionId,
      role: 'user',
      content,
      channel,
      intent: result.intent,
      created_at: now,
    };
    const assistantEntry: ChatHistoryEntry = {
      id: `fallback-assistant-${Date.now()}`,
      session_id: sessionId,
      role: 'assistant',
      content: result.reply,
      channel,
      intent: result.intent,
      created_at: new Date(Date.now() + 1).toISOString(),
    };
    savePresentationState({
      stage: result.stage,
      channel,
      history: [...state.history, userEntry, assistantEntry],
      journeyStatus: result.stage >= 4 ? 'completed_plan_change' : state.journeyStatus,
    });
    return {
      session_id: sessionId,
      reply: result.reply,
      confidence: 1,
      intent_used: result.intent,
      context_updated: { demo_stage: result.stage },
      handoff_required: false,
      handoff_reason: null,
    };
  }
}

export async function getKPIs(): Promise<KPIData> {
  interface GatewayKPIs {
    ces: { value: number; timestamp: string; sample_size: number };
    fcr: { value: number; timestamp: string; sample_size: number };
    consistency_score: { value: number; timestamp: string; sample_size: number };
    nps: { value: number; timestamp: string; sample_size: number };
    cost_per_contact: { value: number; timestamp: string; sample_size: number };
    ttm: { value: number; timestamp: string; sample_size: number };
  }
  const data = await request<GatewayKPIs>('/analytics/kpis');
  return {
    ces: data.ces,
    fcr: data.fcr,
    consistency_score: data.consistency_score,
    nps: data.nps,
    cost_per_contact: data.cost_per_contact,
    ttm: data.ttm,
  };
}

interface ChatHistoryEntry {
  id: string;
  session_id: string;
  role: 'user' | 'assistant';
  content: string;
  channel: string;
  intent?: string | null;
  created_at: string;
}

interface ChatHistoryResponse {
  sessionId: string;
  entries: ChatHistoryEntry[];
  total: number;
}

interface AdminSession {
  session_id: string;
  channel: string;
  status: string;
  current_intent: string | null;
  handoff_pending: boolean;
  last_activity: string | null;
}

interface AdminSessionsResponse {
  sessions: AdminSession[];
  total: number;
}

interface HandoffQueueItem {
  session_id: string;
  channel: string;
  current_intent: string | null;
  handoff_pending: boolean;
  handoff_reason: string | null;
  last_activity: string | null;
}

interface HandoffQueueResponse {
  queue: HandoffQueueItem[];
  total: number;
}

export async function getHistory(sessionId: string): Promise<ChatHistoryResponse> {
  // 1. Try real FastAPI Backend first
  try {
    const res = await fetch(`${BACKEND_BASE}/v1/chat/history`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ session_id: sessionId, limit: 50 }),
    });
    if (res.ok) {
      const data = await res.json();
      return { sessionId: data.session_id, entries: data.entries, total: data.total };
    }
  } catch (err) {
    console.warn("Backend getHistory unavailable, attempting gateway:", err);
  }

  // 2. Try Gateway
  try {
    return await request<ChatHistoryResponse>(`/chat/history?sessionId=${encodeURIComponent(sessionId)}`);
  } catch {
    // 3. Resilient fallback
    const state = presentationState();
    return { sessionId, entries: state.history, total: state.history.length };
  }
}

export async function resetSignal(sessionId: string): Promise<{ success: boolean; protocol: string; message: string }> {
  return request<{ success: boolean; protocol: string; message: string }>('/chat/reset-signal', {
    method: 'POST',
    body: JSON.stringify({ session_id: sessionId }),
  });
}

export async function getAdminSessions(activeOnly = false): Promise<AdminSessionsResponse> {
  return request<AdminSessionsResponse>(`/admin/sessions?active_only=${activeOnly}`);
}

export async function getHandoffQueue(): Promise<HandoffQueueResponse> {
  return request<HandoffQueueResponse>('/admin/handoff-queue');
}

export async function resolveHandoff(sessionId: string): Promise<{ sessionId: string; status: string }> {
  return request<{ sessionId: string; status: string }>(`/admin/handoff/${sessionId}/resolve`, {
    method: 'POST',
  });
}

export async function getCopilotSuggestions(sessionId: string): Promise<{ suggestions: string[] }> {
  return request<{ suggestions: string[] }>(`/admin/copilot/suggestions/${encodeURIComponent(sessionId)}`);
}

export async function sendAgentMessage(sessionId: string, content: string): Promise<{ success: boolean; entry: ChatHistoryEntry }> {
  return request<{ success: boolean; entry: ChatHistoryEntry }>('/admin/chat/agent-message', {
    method: 'POST',
    body: JSON.stringify({ session_id: sessionId, content }),
  });
}

export async function resetDemoState(): Promise<{ success: boolean; message: string }> {
  localStorage.removeItem(PRESENTATION_STORAGE_KEY);
  localStorage.removeItem(PRESENTATION_PORTAL_REQUEST_KEY);
  localStorage.removeItem(PRESENTATION_PLAN_KEY);
  if (getToken()) {
    try {
      const res = await fetch('http://localhost:8000/v1/admin/reset-demo', { method: 'POST' });
      if (res.ok) return res.json();
    } catch {
      // The presentation reset remains local when infrastructure is unavailable.
    }
  }
  return { success: true, message: 'Presentation demo reset locally' };
}

export type { SessionStatus, KPIData, ChatMessage, ChatHistoryEntry, ChatHistoryResponse, AdminSession, AdminSessionsResponse, HandoffQueueItem, HandoffQueueResponse };