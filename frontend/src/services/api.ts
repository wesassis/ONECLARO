const GATEWAY_BASE = '/api/v1';

interface SessionStatus {
  session_id: string;
  active: boolean;
  channel: string;
  current_intent: string | null;
  handoff_pending: boolean;
  context: Record<string, unknown>;
  last_activity: string;
}

interface KPIData {
  ces: { value: number; timestamp: string; sample_size: number };
  fcr: { value: number; timestamp: string; sample_size: number };
  consistency_score: { value: number; timestamp: string; sample_size: number };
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

let jwtToken: string | null = localStorage.getItem('pceu_jwt');

export function setToken(token: string) {
  jwtToken = token;
  localStorage.setItem('pceu_jwt', token);
}

export function clearToken() {
  jwtToken = null;
  localStorage.removeItem('pceu_jwt');
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };
  if (jwtToken) {
    headers['Authorization'] = `Bearer ${jwtToken}`;
  }
  const res = await fetch(`${GATEWAY_BASE}${path}`, { ...options, headers });
  if (!res.ok) {
    throw new Error(`API error ${res.status}: ${res.statusText}`);
  }
  return res.json();
}

export async function getSession(sessionId: string): Promise<SessionStatus> {
  return request<SessionStatus>(`/chat/session/${sessionId}`);
}

export async function sendMessage(
  sessionId: string,
  channel: string,
  content: string,
  metadata?: Record<string, unknown>,
): Promise<ChatMessage> {
  return request<ChatMessage>('/chat/message', {
    method: 'POST',
    body: JSON.stringify({ session_id: sessionId, channel, content, metadata }),
  });
}

export async function getKPIs(): Promise<KPIData> {
  return request<KPIData>('/analytics/kpis');
}

export type { SessionStatus, KPIData, ChatMessage };