import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig, loadDotEnv } from './config.ts';
import { createMysqlPool } from './db/pool.ts';
import { createApp } from './app.ts';
import { evaluateAllDueReminders } from './lib/reminders.ts';

async function main(): Promise<void> {
  loadDotEnv();
  const config = loadConfig();
  const db = createMysqlPool(config.mysql);

  const __filename = fileURLToPath(import.meta.url);
  const projectRoot = path.resolve(path.dirname(__filename), '../..');
  const clientDistDir = path.join(projectRoot, 'dist', 'client');

  const { app, rateLimiter, pushSender } = createApp({
    db,
    config,
    clientDistDir,
  });

  // Periodic background scheduler for due daily weight reminders & monthly height prompts
  const scheduler = setInterval(() => {
    evaluateAllDueReminders(db, pushSender).catch((err) => {
      console.error('[scheduler] Reminder evaluation error:', err);
    });
  }, config.reminderCheckIntervalMs);
  scheduler.unref();

  // Periodic cleanup for expired sessions
  const sessionPurgeTimer = setInterval(() => {
    db.execute('DELETE FROM sessions WHERE expires_at <= CURRENT_TIMESTAMP(3)').catch((err) => {
      console.error('[sessions] Expired session cleanup error:', err);
    });
  }, 60 * 60 * 1000);
  sessionPurgeTimer.unref();

  const server = app.listen(config.port, config.host, () => {
    console.log(
      `[gymlog] Server listening on http://${config.host}:${config.port} (${config.nodeEnv})`
    );
    console.log(
      `[gymlog] Web Push VAPID: ${pushSender.configured ? 'enabled' : 'disabled (set VAPID_PUBLIC_KEY & VAPID_PRIVATE_KEY)'}`
    );
  });

  const shutdown = async () => {
    clearInterval(scheduler);
    clearInterval(sessionPurgeTimer);
    rateLimiter.stop();
    server.close(async () => {
      await db.end();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('[gymlog] Fatal startup error:', err);
  process.exit(1);
});
