import { Router, Response } from 'express';
import { authenticate } from '../middleware/auth';

const router = Router();

const FASTAPI_URL = process.env.FASTAPI_URL || 'http://localhost:8000';

router.post('/message', authenticate, async (req, res: Response) => {
  try {
    const { content, metadata, session_id } = req.body;
    const auth = (req as any).auth;

    if (!content) {
      res.status(400).json({ error: 'Content is required' });
      return;
    }

    const fastapiPayload = {
      session_id: session_id || auth.sessionId,
      channel: auth.channel,
      content,
      metadata: metadata || {},
    };

    const response = await fetch(`${FASTAPI_URL}/v1/chat/message`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(fastapiPayload),
    });

    if (!response.ok) {
      const errText = await response.text();
      res.status(response.status).json({ error: `FastAPI error: ${errText}` });
      return;
    }

    const fastapiData = await response.json() as {
      session_id: string;
      reply: string;
      intent_used: string;
      confidence: number;
      handoff_required: boolean;
      handoff_reason?: string;
    };

    res.json({
      sessionId: fastapiData.session_id,
      reply: fastapiData.reply,
      intent: fastapiData.intent_used,
      confidence: fastapiData.confidence,
      handoffRequired: fastapiData.handoff_required,
      handoffReason: fastapiData.handoff_reason,
    });
  } catch (err: any) {
    res.status(502).json({ error: `Gateway error: ${err.message}` });
  }
});

router.get('/history', authenticate, async (req, res: Response) => {
  try {
    const auth = (req as any).auth;
    const limit = parseInt(req.query.limit as string) || 50;
    const sessionId = (req.query.sessionId as string) || (req.query.session_id as string) || auth.sessionId;

    const response = await fetch(`${FASTAPI_URL}/v1/chat/history`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ session_id: sessionId, limit }),
    });

    if (!response.ok) {
      const errText = await response.text();
      res.status(response.status).json({ error: `FastAPI error: ${errText}` });
      return;
    }

    const data = await response.json() as {
      session_id: string;
      entries: unknown[];
      total: number;
    };
    res.json({
      sessionId: data.session_id,
      entries: data.entries,
      total: data.total,
    });
  } catch (err: any) {
    res.status(502).json({ error: `Gateway error: ${err.message}` });
  }
});

router.post('/reset-signal', authenticate, async (req, res: Response) => {
  try {
    const { session_id } = req.body;
    const auth = (req as any).auth;
    const targetSessionId = session_id || auth.sessionId;

    const response = await fetch(`${FASTAPI_URL}/v1/chat/reset-signal`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ session_id: targetSessionId }),
    });

    if (!response.ok) {
      const errText = await response.text();
      res.status(response.status).json({ error: `FastAPI error: ${errText}` });
      return;
    }

    const data = await response.json();
    res.json(data);
  } catch (err: any) {
    res.status(502).json({ error: `Gateway error: ${err.message}` });
  }
});

router.get('/session', authenticate, async (req, res: Response) => {
  try {
    const auth = (req as any).auth;

    const response = await fetch(`${FASTAPI_URL}/v1/chat/session/${auth.sessionId}`);

    if (!response.ok) {
      if (response.status === 404) {
        res.status(404).json({ error: 'Session not found' });
        return;
      }
      const errText = await response.text();
      res.status(response.status).json({ error: `FastAPI error: ${errText}` });
      return;
    }

    const data = await response.json() as {
      session_id: string;
      active: boolean;
      channel: string;
      current_intent?: string;
      handoff_pending: boolean;
      last_activity: string;
    };
    res.json({
      sessionId: data.session_id,
      active: data.active,
      channel: data.channel,
      currentIntent: data.current_intent,
      handoffPending: data.handoff_pending,
      lastActivity: data.last_activity,
    });
  } catch (err: any) {
    res.status(502).json({ error: `Gateway error: ${err.message}` });
  }
});


router.get('/session/:sessionId', authenticate, async (req, res: Response) => {
  try {
    const { sessionId } = req.params;
    const response = await fetch(`${FASTAPI_URL}/v1/session/${sessionId}`);

    if (!response.ok) {
      if (response.status === 404) {
        res.status(404).json({ error: 'Session not found' });
        return;
      }
      const errText = await response.text();
      res.status(response.status).json({ error: `FastAPI error: ${errText}` });
      return;
    }

    const data = await response.json() as {
      session_id: string;
      active: boolean;
      channel: string;
      current_intent?: string;
      handoff_pending: boolean;
      last_activity: string;
      context?: Record<string, any>;
      journey_start?: string;
      active_ticket?: any;
      ai_summary?: string;
    };
    res.json({
      sessionId: data.session_id,
      active: data.active,
      channel: data.channel,
      currentIntent: data.current_intent,
      handoffPending: data.handoff_pending,
      lastActivity: data.last_activity,
      context: data.context || {},
      journeyStart: data.journey_start,
      activeTicket: data.active_ticket,
      aiSummary: data.ai_summary,
    });
  } catch (err: any) {
    res.status(502).json({ error: `Gateway error: ${err.message}` });
  }
});

export default router;