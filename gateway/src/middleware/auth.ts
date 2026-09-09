import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { AuthPayload } from '../types';

const JWT_SECRET = process.env.JWT_SECRET || 'pceu-jwt-secret';

export function authenticate(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;

  if (!authHeader) {
    res.status(401).json({
      success: false,
      data: null,
      error: 'Missing Authorization header',
      meta: { timestamp: new Date().toISOString(), requestId: '', version: '0.1.0' },
    });
    return;
  }

  const parts = authHeader.split(' ');
  if (parts.length !== 2 || parts[0] !== 'Bearer') {
    res.status(401).json({
      success: false,
      data: null,
      error: 'Authorization header must be: Bearer <token>',
      meta: { timestamp: new Date().toISOString(), requestId: '', version: '0.1.0' },
    });
    return;
  }

  try {
    const decoded = jwt.verify(parts[1], JWT_SECRET) as AuthPayload;
    (req as any).auth = decoded;
    next();
  } catch (err) {
    res.status(401).json({
      success: false,
      data: null,
      error: 'Invalid or expired token',
      meta: { timestamp: new Date().toISOString(), requestId: '', version: '0.1.0' },
    });
  }
}

export function signToken(payload: AuthPayload): string {
  const expiresIn = process.env.JWT_EXPIRES_IN || '24h';
  const options: jwt.SignOptions = { expiresIn: expiresIn as any };
  return jwt.sign(payload, JWT_SECRET, options);
}