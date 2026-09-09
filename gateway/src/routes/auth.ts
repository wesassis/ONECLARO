import { Router, Response } from 'express';
import { signToken } from '../middleware/auth';
import { AuthPayload } from '../types';

const router = Router();

router.post('/login', (req, res: Response) => {
  const { email, password, channel } = req.body;

  if (!email || !password) {
    res.status(400).json({ error: 'Email and password are required' });
    return;
  }

  if (email === 'admin@pceu.com' && password === 'admin123') {
    const payload: AuthPayload = {
      sub: 'user-admin-001',
      sessionId: `sess-${Date.now()}`,
      channel: (channel as 'web' | 'whatsapp') || 'web',
      roles: ['admin', 'agent'],
    };
    const token = signToken(payload);
    res.json({ token, user: { id: payload.sub, email, name: 'Admin User', roles: payload.roles } });
    return;
  }

  res.status(401).json({ error: 'Invalid credentials' });
});

router.post('/register', (req, res: Response) => {
  const { email, name, channel } = req.body;

  if (!email || !name) {
    res.status(400).json({ error: 'Email and name are required' });
    return;
  }

  const userId = `user-${Date.now()}`;
  const payload: AuthPayload = {
    sub: userId,
    sessionId: `sess-${Date.now()}`,
    channel: (channel as 'web' | 'whatsapp') || 'web',
    roles: ['user'],
  };
  const token = signToken(payload);

  res.status(201).json({
    token,
    user: { id: userId, email, name, roles: ['user'] },
  });
});

export default router;