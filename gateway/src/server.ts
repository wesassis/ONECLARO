import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import authRoutes from './routes/auth';
import chatRoutes from './routes/chat';
import v1ChatRoutes from './routes/chat';
import adminRoutes from './routes/admin';
import journeyRoutes from './routes/journey';
import analyticsRoutes from './routes/analytics';
import { requestMetadata, responseNormalizer, requestLogger } from './middleware/normalizer';

const app = express();
const PORT = parseInt(process.env.PORT || '3000', 10);

app.use(helmet());
app.use(cors());
app.use(express.json());

app.use(requestMetadata);
app.use(responseNormalizer);
app.use(requestLogger);

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'api-gateway', version: '0.1.0' });
});

app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/chat', chatRoutes);
app.use('/v1/chat', v1ChatRoutes);
app.use('/api/v1/admin', adminRoutes);
app.use('/api/v1/journey', journeyRoutes);
app.use('/api/v1/analytics', analyticsRoutes);

app.use((_req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('Unhandled error:', err.message);
  res.status(500).json({ error: 'Internal server error' });
});

if (process.env.NODE_ENV !== 'test') {
  app.listen(PORT, () => {
    console.log(`API Gateway running on port ${PORT}`);
  });
}

export default app;