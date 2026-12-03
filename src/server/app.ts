import fs from 'node:fs';
import path from 'node:path';
import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import type { AppConfig } from './config.ts';
import type { DatabaseExecutor } from './db/pool.ts';
import { parseTrustedProxyEntries, resolveClientIp } from './lib/clientIp.ts';
import { createRateLimiter, type RateLimiterStore } from './middleware/rateLimit.ts';
import {
  compressedJsonBodyParser,
  responseCompression,
} from './middleware/compression.ts';
import { createSessionManager, securityHeaders } from './middleware/security.ts';
import { createPushSender, type PushSender } from './lib/reminders.ts';
import { createAuthRoutes } from './routes/authRoutes.ts';
import { createWorkoutRoutes } from './routes/workoutRoutes.ts';
import { createMeasurementRoutes } from './routes/measurementRoutes.ts';
import { createReminderRoutes } from './routes/reminderRoutes.ts';
import { createAccountRoutes } from './routes/accountRoutes.ts';

export interface AppDependencies {
  db: DatabaseExecutor;
  config: AppConfig;
  pushSender?: PushSender;
  clientDistDir?: string;
  rateLimiterNow?: () => number;
  preCsrfSecret?: string;
}

export interface CreatedApp {
  app: Express;
  rateLimiter: RateLimiterStore;
  pushSender: PushSender;
}

export function createApp(deps: AppDependencies): CreatedApp {
  const { db, config } = deps;
  const app = express();
  app.disable('x-powered-by');

  const trustedRanges = parseTrustedProxyEntries(config.trustedProxies);
  const pushSender = deps.pushSender ?? createPushSender(db, config);
  const rateLimiter = createRateLimiter({
    maxRequests: config.rateLimitMax,
    windowMs: config.rateLimitWindowMs,
    now: deps.rateLimiterNow,
  });
  const sessionManager = createSessionManager(db, config, trustedRanges, deps.preCsrfSecret);

  // Global response headers & Brotli/gzip response compression
  app.use(securityHeaders);
  app.use(responseCompression(128));

  // Safely determine client IP once per request
  app.use((req, _res, next) => {
    req.clientIp = resolveClientIp(req, trustedRanges);
    next();
  });

  // API pipeline: strict 10 req/min/IP rate limit + compressed/bounded JSON parser + session
  const apiRouter = express.Router();
  apiRouter.use(rateLimiter.middleware);
  apiRouter.use(
    compressedJsonBodyParser({
      maxCompressedBodyBytes: config.maxCompressedBodyBytes,
      maxDecompressedBodyBytes: config.maxDecompressedBodyBytes,
    })
  );
  apiRouter.use(sessionManager.attachSession);

  apiRouter.get('/health', (_req, res) => {
    res.json({ ok: true, service: 'gymlog' });
  });

  apiRouter.use(createAuthRoutes(db, sessionManager, pushSender));
  apiRouter.use('/workouts', createWorkoutRoutes(db, sessionManager));
  apiRouter.use('/measurements', createMeasurementRoutes(db, sessionManager, pushSender));
  apiRouter.use(createReminderRoutes(db, sessionManager, pushSender));
  apiRouter.use('/account', createAccountRoutes(db, sessionManager));

  apiRouter.use((_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.', code: 'NOT_FOUND' });
  });

  app.use('/api', apiRouter);

  // Serve compiled frontend assets when present
  const clientDistDir = deps.clientDistDir ?? path.resolve(process.cwd(), 'dist', 'client');
  if (fs.existsSync(clientDistDir)) {
    app.get('/sw.js', (req, res, next) => {
      const swPath = path.join(clientDistDir, 'sw.js');
      if (!fs.existsSync(swPath)) {
        next();
        return;
      }
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.setHeader('Service-Worker-Allowed', '/');
      res.sendFile(swPath);
    });

    app.use(
      '/assets',
      express.static(path.join(clientDistDir, 'assets'), {
        maxAge: '30d',
        immutable: true,
      })
    );

    app.use(
      express.static(clientDistDir, {
        index: false,
        maxAge: '1h',
      })
    );

    app.get('/{*splat}', (req, res, next) => {
      if (req.path.startsWith('/api')) {
        next();
        return;
      }
      const indexPath = path.join(clientDistDir, 'index.html');
      if (!fs.existsSync(indexPath)) {
        res.status(404).send('Frontend build not found.');
        return;
      }
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(indexPath);
    });
  }

  // Centralized safe error handler (never leaks SQL/internal stack traces to client)
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (config.nodeEnv !== 'test') {
      console.error('[gymlog] Unhandled server error:', err);
    }
    if (res.headersSent) return;
    res.status(500).json({
      error: 'An internal server error occurred.',
      code: 'INTERNAL_ERROR',
    });
  });

  return { app, rateLimiter, pushSender };
}
