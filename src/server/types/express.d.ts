import type { AuthenticatedSession } from '../middleware/security.ts';

declare global {
  namespace Express {
    interface Request {
      clientIp: string;
      authSession: AuthenticatedSession | null;
    }
  }
}

export {};
