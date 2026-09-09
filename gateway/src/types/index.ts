export interface ApiResponse<T = unknown> {
  success: boolean;
  data: T | null;
  error: string | null;
  meta: {
    timestamp: string;
    requestId: string;
    version: string;
  };
}

export interface AuthPayload {
  sub: string;
  sessionId: string;
  channel: 'web' | 'whatsapp';
  roles: string[];
}

export interface ChatMessage {
  sessionId: string;
  channel: 'web' | 'whatsapp';
  content: string;
  metadata?: Record<string, unknown>;
}

export interface ChatReply {
  sessionId: string;
  reply: string;
  intent: string;
  confidence: number;
  handoffRequired: boolean;
  handoffReason?: string;
}

export interface SessionStatus {
  sessionId: string;
  active: boolean;
  channel: string;
  currentIntent?: string;
  handoffPending: boolean;
  lastActivity: string;
}

export interface HandoffEntry {
  sessionId: string;
  reason: string;
  contextSnapshot: Record<string, unknown>;
  createdAt: string;
  handled: boolean;
}

export interface User {
  id: string;
  email: string;
  name: string;
  roles: string[];
  createdAt: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface ActiveTicket {
  id: string;
  subject: string;
  status: string;
  priority: string;
  createdAt: string;
  updatedAt: string;
}

export interface IngestResponse {
  shadowId: string;
  sessionId: string;
  channel: string;
  journeyStart: string;
  status: string;
}

export interface SessionDetail {
  sessionId: string;
  channel: string;
  active: boolean;
  currentIntent?: string;
  handoffPending: boolean;
  context: Record<string, unknown>;
  journeyStart: string;
  lastActivity: string;
  activeTicket: ActiveTicket | null;
}