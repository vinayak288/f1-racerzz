import 'dotenv/config';
import express from 'express';
import http from 'http';
import cors from 'cors';
import { Server } from 'socket.io';
import { DataStore } from './store.js';
import { RoomManager } from './roomManager.js';
import { AuthenticatedRequest, requireAuth, signLocalToken, verifyToken } from './authMiddleware.js';
import { MAP_CONFIG_BY_ID } from '../../shared/maps.js';
import { calculateRaceReward } from '../../shared/progression.js';
import { GameMode, MapId } from '../../shared/types.js';

const PORT = Number(process.env.PORT || 4000);
const CORS_ORIGINS = (process.env.CORS_ORIGIN || '*')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

const app = express();
app.use(
  cors({
    origin: CORS_ORIGINS.includes('*') ? true : CORS_ORIGINS,
    credentials: true,
  })
);
app.use(express.json({ limit: '1mb' }));

const httpServer = http.createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: CORS_ORIGINS.includes('*') ? true : CORS_ORIGINS,
    methods: ['GET', 'POST'],
  },
});

const store = new DataStore();
const rooms = new RoomManager(io, store);

// Health Check
app.get('/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'f1-racerzz-multiplayer',
    persistence: store.isSupabaseEnabled() ? 'supabase' : 'local_json',
    activeRooms: rooms.listPublicRooms().length,
  });
});

// Local Auth Endpoints (used when frontend is not using Supabase Auth directly)
app.post('/api/auth/register', async (req, res) => {
  try {
    const { email, username, password } = req.body as {
      email?: string;
      username?: string;
      password?: string;
    };
    if (!email || !username || !password || password.length < 6) {
      res.status(400).json({ error: 'Valid email, username, and password (6+ chars) required.' });
      return;
    }
    if (store.isSupabaseEnabled()) {
      res.status(400).json({ error: 'Use Supabase Auth signup when Supabase is enabled.' });
      return;
    }
    const bundle = await store.registerLocalUser(email, username, password);
    const token = signLocalToken(bundle.profile.userId, email);
    res.json({ token, ...bundle });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { identifier, password } = req.body as { identifier?: string; password?: string };
    if (!identifier || !password) {
      res.status(400).json({ error: 'Email/username and password are required.' });
      return;
    }
    if (store.isSupabaseEnabled()) {
      res.status(400).json({ error: 'Use Supabase Auth login when Supabase is enabled.' });
      return;
    }
    const bundle = await store.loginLocalUser(identifier, password);
    const token = signLocalToken(bundle.profile.userId, identifier);
    res.json({ token, ...bundle });
  } catch (err) {
    res.status(401).json({ error: (err as Error).message });
  }
});

// Bootstrap or Fetch Authenticated Player Profile & Progress
app.get('/api/player/me', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const username = req.query.username ? String(req.query.username) : undefined;
    let bundle = await store.getPlayerBundle(req.user!.userId);
    if (!bundle && store.isSupabaseEnabled()) {
      bundle = await store.ensureSupabaseUser(req.user!.userId, req.user!.email, username);
    }
    if (!bundle) {
      res.status(404).json({ error: 'Player profile not found' });
      return;
    }
    res.json(bundle);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.patch('/api/player/profile', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const bundle = await store.updateProfile(req.user!.userId, req.body);
    res.json(bundle);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.post('/api/player/unlock-car', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { carId } = req.body as { carId: string };
    const bundle = await store.unlockCar(req.user!.userId, carId);
    res.json(bundle);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.post('/api/player/customize', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const bundle = await store.saveCustomization(req.user!.userId, req.body);
    res.json(bundle);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.post('/api/player/friends', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { playerTag } = req.body as { playerTag: string };
    const bundle = await store.addFriendByTag(req.user!.userId, playerTag);
    res.json(bundle);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

// Solo / Time Trial Race Result Submission (Authoritative XP & Credits calculation)
app.post('/api/races/complete', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const {
      mapId,
      mode,
      carId,
      position,
      totalRacers,
      lapsCompleted,
      totalTimeMs,
      bestLapMs,
      distanceKm,
      topSpeedKmh,
      damage,
    } = req.body as {
      mapId: MapId;
      mode: GameMode;
      carId: string;
      position: number;
      totalRacers: number;
      lapsCompleted: number;
      totalTimeMs: number;
      bestLapMs: number | null;
      distanceKm: number;
      topSpeedKmh: number;
      damage: number;
    };

    const mapCfg = MAP_CONFIG_BY_ID[mapId];
    if (!mapCfg) {
      res.status(400).json({ error: 'Invalid mapId' });
      return;
    }

    const reward = calculateRaceReward({
      mode,
      position,
      totalRacers,
      lapsCompleted,
      bestLapMs,
      parLapMs: mapCfg.parLapMs,
      damage,
    });

    const bundle = await store.recordRaceResult({
      userId: req.user!.userId,
      mapId,
      gameMode: mode,
      carId,
      position,
      totalRacers,
      totalTimeMs,
      bestLapMs,
      distanceKm,
      topSpeedKmh,
      xpEarned: reward.xp,
      creditsEarned: reward.credits,
    });

    res.json({ reward, bundle });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

// Leaderboards
app.get('/api/leaderboard', async (req, res) => {
  try {
    const mapId = req.query.mapId ? (String(req.query.mapId) as MapId) : undefined;
    const friendsParam = req.query.friendIds ? String(req.query.friendIds) : '';
    const friendIds = friendsParam
      ? friendsParam.split(',').map((s) => s.trim()).filter(Boolean)
      : undefined;
    const rows = await store.getLeaderboard(mapId, friendIds);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Multiplayer Rooms REST API
app.get('/api/rooms', (_req, res) => {
  res.json(rooms.listPublicRooms());
});

app.get('/api/rooms/:code', (req, res) => {
  const room = rooms.getRoomByCode(String(req.params.code));
  if (!room) {
    res.status(404).json({ error: 'Room not found' });
    return;
  }
  res.json(room);
});

app.post('/api/rooms', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const room = await rooms.createRoom({
      userId: req.user!.userId,
      ...req.body,
    });
    res.json(room);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.post('/api/rooms/join', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const room = await rooms.joinRoom({
      userId: req.user!.userId,
      ...req.body,
    });
    res.json(room);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.post('/api/rooms/:code/leave', requireAuth, (req: AuthenticatedRequest, res) => {
  rooms.leaveRoom(req.user!.userId, String(req.params.code));
  res.json({ ok: true });
});

// Socket.IO Real-Time Multiplayer Networking
io.use(async (socket, next) => {
  const token = (socket.handshake.auth?.token as string) || '';
  const user = await verifyToken(token);
  if (!user) {
    next(new Error('Unauthorized socket connection'));
    return;
  }
  socket.data.userId = user.userId;
  next();
});

io.on('connection', (socket) => {
  const userId = socket.data.userId as string;

  socket.on('room:attach', (payload: { roomCode: string }) => {
    rooms.attachSocket(socket, userId, payload.roomCode);
  });

  socket.on('room:updateCar', (payload) => {
    rooms.handleSocketUpdateCar(socket, payload);
  });

  socket.on('room:ready', (payload: { isReady: boolean }) => {
    rooms.handleToggleReady(socket, payload.isReady);
  });

  socket.on('room:settings', (payload) => {
    rooms.handleUpdateSettings(socket, payload);
  });

  socket.on('room:start', () => {
    rooms.handleStartRace(socket);
  });

  socket.on('room:chat', (payload: { text: string }) => {
    rooms.handleChatMessage(socket, payload.text);
  });

  socket.on('race:state', (state) => {
    rooms.handleVehicleTelemetry(socket, state);
  });

  socket.on('disconnect', () => {
    rooms.handleDisconnect(socket);
  });
});

httpServer.listen(PORT, () => {
  console.log(`[F1 Racerzz Server] Listening on port ${PORT}`);
});
