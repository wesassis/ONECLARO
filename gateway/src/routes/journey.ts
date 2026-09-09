import { Router, Response } from 'express';
import { authenticate } from '../middleware/auth';

const router = Router();
const FASTAPI_URL = process.env.FASTAPI_URL || 'http://localhost:8000';

router.post('/ingest', authenticate, async (req, res: Response) => {
  try {
    const auth = (req as any).auth;
    const { context, lastIntent, externalRef, metadata } = req.body;

    const fastapiPayload = {
      session_id: auth.sessionId,
      channel: auth.channel,
      user_id: auth.sub,
      external_ref: externalRef || null,
      context: context || {},
      last_intent: lastIntent || null,
      metadata: { ...(metadata || {}), source: 'api-gateway' },
    };

    const response = await fetch(`${FASTAPI_URL}/v1/ingest`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(fastapiPayload),
    });

    if (!response.ok) {
      const errText = await response.text();
      res.status(response.status).json({ error: `FastAPI error: ${errText}` });
      return;
    }

    const data = await response.json() as {
      shadow_id: string;
      session_id: string;
      channel: string;
      journey_start: string;
      status: string;
    };
    res.status(201).json({
      shadowId: data.shadow_id,
      sessionId: data.session_id,
      channel: data.channel,
      journeyStart: data.journey_start,
      status: data.status,
    });
  } catch (err: any) {
    res.status(502).json({ error: `Gateway error: ${err.message}` });
  }
});

router.get('/session', authenticate, async (req, res: Response) => {
  try {
    const auth = (req as any).auth;
    const channel = (req.query.channel as string) || auth.channel;

    const response = await fetch(
      `${FASTAPI_URL}/v1/session/${auth.sessionId}?channel=${channel}`
    );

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
      channel: string;
      active: boolean;
      current_intent?: string;
      handoff_pending: boolean;
      context: Record<string, unknown>;
      journey_start: string;
      last_activity: string;
      active_ticket?: {
        id: string;
        subject: string;
        status: string;
        priority: string;
        created_at: string;
        updated_at: string;
      } | null;
    };
    res.json({
      sessionId: data.session_id,
      channel: data.channel,
      active: data.active,
      currentIntent: data.current_intent,
      handoffPending: data.handoff_pending,
      context: data.context,
      journeyStart: data.journey_start,
      lastActivity: data.last_activity,
      activeTicket: data.active_ticket
        ? {
            id: data.active_ticket.id,
            subject: data.active_ticket.subject,
            status: data.active_ticket.status,
            priority: data.active_ticket.priority,
            createdAt: data.active_ticket.created_at,
            updatedAt: data.active_ticket.updated_at,
          }
        : null,
    });
  } catch (err: any) {
    res.status(502).json({ error: `Gateway error: ${err.message}` });
  }
});

export default router;