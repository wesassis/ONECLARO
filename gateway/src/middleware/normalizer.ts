import { Request, Response, NextFunction } from 'express';
import { v4 as uuidv4 } from 'uuid';

export function requestMetadata(req: Request, _res: Response, next: NextFunction): void {
  const requestId = uuidv4();
  (req as any).requestId = requestId;
  (req as any).startTime = Date.now();
  next();
}

export function responseNormalizer(req: Request, res: Response, next: NextFunction): void {
  const originalJson = res.json.bind(res);

  res.json = function (body: unknown) {
    const requestId = (req as any).requestId || '';
    const runId = req.headers['x-paperclip-run-id'] || '';

    const normalized = {
      success: res.statusCode < 400,
      data: res.statusCode < 400 ? body : null,
      error: res.statusCode >= 400 ? body : null,
      meta: {
        timestamp: new Date().toISOString(),
        requestId,
        version: '0.1.0',
      },
    };

    const normalizedHeaders = {
      ...res.getHeaders(),
      'x-request-id': requestId,
      'x-paperclip-run-id': runId,
    };
    res.set(normalizedHeaders);

    return originalJson(normalized);
  } as any;

  next();
}

export function requestLogger(req: Request, res: Response, next: NextFunction): void {
  const start = Date.now();
  res.on('finish', () => {
    const duration = Date.now() - start;
    const log = {
      method: req.method,
      path: req.path,
      status: res.statusCode,
      duration: `${duration}ms`,
      requestId: (req as any).requestId,
      auth: (req as any).auth?.sub || 'anonymous',
    };
    console.log(JSON.stringify(log));
  });
  next();
}