import { Router, Response } from 'express';
import { authenticate } from '../middleware/auth';

const router = Router();
const FASTAPI_URL = process.env.FASTAPI_URL || 'http://localhost:8000';

router.get('/kpis', authenticate, async (_req, res: Response) => {
  try {
    const response = await fetch(`${FASTAPI_URL}/api/analytics/kpis`);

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
