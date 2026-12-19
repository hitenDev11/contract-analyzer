import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { env } from './config/env';
import authRoutes from './routes/auth.routes';
import contractRoutes from './routes/contract.routes';
import userRoutes from './routes/user.routes';
import chatRoutes from './routes/chat.routes';
import { errorHandler } from './middleware/errorHandler.middleware';

const app = express();

// Configure proxy trust safely so req.ip cannot be spoofed by untrusted X-Forwarded-For headers
app.set('trust proxy', env.TRUST_PROXY);

// Middlewares
app.use(
  cors(
    env.CORS_ORIGINS
      ? { origin: env.CORS_ORIGINS, credentials: true }
      : env.NODE_ENV === 'production'
        ? { origin: false }
        : undefined
  )
);
app.use(express.json());
app.use(cookieParser());
app.use(express.urlencoded({ extended: true }));

// Health check route
app.get('/health', (_req, res) => {
  res.status(200).json({
    success: true,
    message: 'Contract Analyzer API is running',
    timestamp: new Date().toISOString(),
  });
});

// Authentication routes
app.use('/api/auth', authRoutes);

// User management routes
app.use('/api/users', userRoutes);

// Contract routes
app.use('/api/contracts', contractRoutes);

// Chats routes
app.use('/api', chatRoutes);

// Global error handling middleware (must be registered after routes)
app.use(errorHandler);

export default app;
