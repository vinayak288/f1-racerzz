import jwt from 'jsonwebtoken';
import { Request, Response, NextFunction } from 'express';
import { createClient } from '@supabase/supabase-js';

export interface AuthenticatedRequest extends Request {
  user?: {
    userId: string;
    email: string;
  };
}

const JWT_SECRET = process.env.JWT_SECRET || 'f1-racerzz-dev-secret-key';

let supabaseAuthClient: ReturnType<typeof createClient> | null = null;
function getSupabaseAuthClient() {
  if (supabaseAuthClient) return supabaseAuthClient;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (url && key && !url.includes('your-project')) {
    supabaseAuthClient = createClient(url, key, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
  }
  return supabaseAuthClient;
}

export function signLocalToken(userId: string, email: string): string {
  return jwt.sign({ userId, email }, JWT_SECRET, { expiresIn: '7d' });
}

export async function verifyToken(
  token: string
): Promise<{ userId: string; email: string } | null> {
  if (!token) return null;

  // Try Supabase JWT verification if configured
  const supa = getSupabaseAuthClient();
  if (supa) {
    try {
      const { data, error } = await supa.auth.getUser(token);
      if (!error && data.user) {
        return {
          userId: data.user.id,
          email: data.user.email || '',
        };
      }
    } catch {
      // Fallback to local JWT check below
    }
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET) as { userId: string; email: string };
    return { userId: decoded.userId, email: decoded.email };
  } catch {
    return null;
  }
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  const user = await verifyToken(token);
  if (!user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  req.user = user;
  next();
}
