import { Router, Response } from 'express';
import { authenticate } from '../middleware/auth';

const router = Router();
const FASTAPI_URL = process.env.FASTAPI_URL || 'http://localhost:8000';

router.get('/handoff-queue', authenticate, async (_req, res: Response) => {
  try {
    const auth = (_req as any).auth;
    if (!auth.roles.includes('admin')) {
      res.status(403).json({ error: 'Admin role required' });
      return;
    }

    const response = await fetch(`${FASTAPI_URL}/api/v1/admin/handoff-queue`);

    if (!response.ok) {
      const errText = await response.text();
      res.status(response.status).json({ error: `FastAPI error: ${errText}` });
      return;
    }

    const data = await response.json() as {
      queue: unknown[];
      total: number;
    };
    res.json({
      queue: data.queue,
      total: data.total,
    });
  } catch (err: any) {
    res.status(502).json({ error: `Gateway error: ${err.message}` });
  }
});

router.post('/handoff/:sessionId/resolve', authenticate, async (req, res: Response) => {
  try {
    const auth = (req as any).auth;
    if (!auth.roles.includes('admin')) {
      res.status(403).json({ error: 'Admin role required' });
      return;
    }

    const { sessionId } = req.params;
    const response = await fetch(`${FASTAPI_URL}/api/v1/admin/handoff/${sessionId}/resolve`, {
      method: 'POST',
    });

    if (!response.ok) {
      const errText = await response.text();
      res.status(response.status).json({ error: `FastAPI error: ${errText}` });
      return;
    }

    res.json({ sessionId, status: 'resolved' });
  } catch (err: any) {
    res.status(502).json({ error: `Gateway error: ${err.message}` });
  }
});

router.get('/sessions', authenticate, async (req, res: Response) => {
  try {
    const auth = (req as any).auth;
    if (!auth.roles.includes('admin')) {
      res.status(403).json({ error: 'Admin role required' });
      return;
    }

    const activeOnly = req.query.active_only === 'true';
    const response = await fetch(`${FASTAPI_URL}/api/v1/admin/sessions?active_only=${activeOnly}`);

    if (!response.ok) {
      const errText = await response.text();
      res.status(response.status).json({ error: `FastAPI error: ${errText}` });
      return;
    }

    const data = await response.json() as Record<string, unknown>;
    res.json(data);
  } catch (err: any) {
    res.status(502).json({ error: `Gateway error: ${err.message}` });
  }
});

router.get('/copilot/suggestions/:sessionId', authenticate, async (req, res: Response) => {
  try {
    const auth = (req as any).auth;
    if (!auth.roles.includes('admin')) {
      res.status(403).json({ error: 'Admin role required' });
      return;
    }

    const { sessionId } = req.params;
    const response = await fetch(`${FASTAPI_URL}/v1/copilot/suggestions/${sessionId}`);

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

router.post('/chat/agent-message', authenticate, async (req, res: Response) => {
  try {
    const auth = (req as any).auth;
    if (!auth.roles.includes('admin')) {
      res.status(403).json({ error: 'Admin role required' });
      return;
    }

    const { session_id, content } = req.body;
    const response = await fetch(`${FASTAPI_URL}/v1/chat/agent-message`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ session_id, content }),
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

router.post('/reset-demo', authenticate, async (req, res: Response) => {
  try {
    const auth = (req as any).auth;
    if (!auth.roles.includes('admin')) {
      res.status(403).json({ error: 'Admin role required' });
      return;
    }

    const response = await fetch(`${FASTAPI_URL}/v1/admin/reset-demo`, {
      method: 'POST',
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

export default router;