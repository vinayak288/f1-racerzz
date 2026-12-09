import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { Server, Socket } from 'socket.io';
import {
  CarCustomization,
  MapId,
  MultiplayerRaceType,
  NetVehicleState,
  RaceResultEntry,
  RoomPlayer,
  RoomState,
} from '../../shared/types.js';
import { CAR_MAP } from '../../shared/cars.js';
import { MAP_CONFIG_BY_ID } from '../../shared/maps.js';
import { calculateRaceReward } from '../../shared/progression.js';
import { DataStore, normalizeCustomization } from './store.js';

interface InternalRoom extends RoomState {
  passwordHash: string | null;
  liveStates: Map<string, NetVehicleState>;
  disconnectTimers: Map<string, NodeJS.Timeout>;
  finishCommitted: boolean;
}

export class RoomManager {
  private rooms = new Map<string, InternalRoom>();
  private socketUserMap = new Map<string, { userId: string; roomCode: string }>();

  constructor(
    private readonly io: Server,
    private readonly store: DataStore
  ) {}

  private generateRoomCode(): string {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    return this.rooms.has(code) ? this.generateRoomCode() : code;
  }

  public listPublicRooms(): RoomState[] {
    return Array.from(this.rooms.values())
      .filter((r) => !r.isPrivate && r.status !== 'finished')
      .map((r) => this.sanitizeRoom(r));
  }

  public getRoomByCode(roomCode: string): RoomState | null {
    const r = this.rooms.get(roomCode.toUpperCase());
    return r ? this.sanitizeRoom(r) : null;
  }

  public async createRoom(params: {
    userId: string;
    name: string;
    isPrivate: boolean;
    password?: string;
    mapId: MapId;
    raceType: MultiplayerRaceType;
    laps: number;
    maxPlayers: number;
    damageEnabled: boolean;
    carId: string;
    customization?: CarCustomization;
  }): Promise<RoomState> {
    const bundle = await this.store.getPlayerBundle(params.userId);
    if (!bundle) throw new Error('Player account not found');

    const roomCode = this.generateRoomCode();
    const id = crypto.randomUUID();
    const passwordHash =
      params.password && params.password.trim().length > 0
        ? await bcrypt.hash(params.password.trim(), 8)
        : null;

    const hostPlayer: RoomPlayer = {
      userId: params.userId,
      username: bundle.profile.username,
      avatarUrl: bundle.profile.avatarUrl,
      level: bundle.profile.level,
      carId: CAR_MAP[params.carId] ? params.carId : 'aichi-supra-mk5',
      customization: normalizeCustomization(params.carId, params.customization),
      isReady: true,
      isHost: true,
      isConnected: true,
      slotIndex: 0,
    };

    const room: InternalRoom = {
      id,
      roomCode,
      name: params.name.trim().slice(0, 32) || `${bundle.profile.username}'s GP`,
      hostUserId: params.userId,
      isPrivate: Boolean(params.isPrivate),
      hasPassword: Boolean(passwordHash),
      passwordHash,
      mapId: MAP_CONFIG_BY_ID[params.mapId] ? params.mapId : 'circuit',
      raceType: params.raceType || 'circuit',
      laps: Math.max(1, Math.min(10, Number(params.laps) || 3)),
      maxPlayers: Math.max(2, Math.min(8, Number(params.maxPlayers) || 8)),
      damageEnabled: Boolean(params.damageEnabled),
      status: 'waiting',
      players: [hostPlayer],
      createdAt: new Date().toISOString(),
      liveStates: new Map(),
      disconnectTimers: new Map(),
      finishCommitted: false,
    };

    this.rooms.set(roomCode, room);
    return this.sanitizeRoom(room);
  }

  public async joinRoom(params: {
    userId: string;
    roomCode: string;
    password?: string;
    carId: string;
    customization?: CarCustomization;
  }): Promise<RoomState> {
    const code = params.roomCode.trim().toUpperCase();
    const room = this.rooms.get(code);
    if (!room) throw new Error('Room not found');

    const existing = room.players.find((p) => p.userId === params.userId);
    if (existing) {
      // Reconnecting player reclaims seat without duplicate entry
      const timer = room.disconnectTimers.get(params.userId);
      if (timer) {
        clearTimeout(timer);
        room.disconnectTimers.delete(params.userId);
      }
      existing.isConnected = true;
      return this.sanitizeRoom(room);
    }

    if (room.status !== 'waiting') {
      throw new Error('Race already in progress in this room');
    }
    if (room.players.length >= room.maxPlayers) {
      throw new Error('Room is full');
    }

    if (room.passwordHash) {
      const ok = await bcrypt.compare((params.password || '').trim(), room.passwordHash);
      if (!ok) throw new Error('Incorrect room password');
    }

    const bundle = await this.store.getPlayerBundle(params.userId);
    if (!bundle) throw new Error('Player account not found');

    const usedSlots = new Set(room.players.map((p) => p.slotIndex));
    let slotIndex = 0;
    while (usedSlots.has(slotIndex)) slotIndex++;

    room.players.push({
      userId: params.userId,
      username: bundle.profile.username,
      avatarUrl: bundle.profile.avatarUrl,
      level: bundle.profile.level,
      carId: CAR_MAP[params.carId] ? params.carId : 'aichi-supra-mk5',
      customization: normalizeCustomization(params.carId, params.customization),
      isReady: false,
      isHost: false,
      isConnected: true,
      slotIndex,
    });

    this.broadcastRoomState(room);
    return this.sanitizeRoom(room);
  }

  public attachSocket(socket: Socket, userId: string, roomCode: string): void {
    const code = roomCode.trim().toUpperCase();
    const room = this.rooms.get(code);
    if (!room) {
      socket.emit('room:error', { message: 'Room no longer exists' });
      return;
    }

    const player = room.players.find((p) => p.userId === userId);
    if (!player) {
      socket.emit('room:error', { message: 'Join the room before connecting socket' });
      return;
    }

    // Prevent duplicate active sockets for the same user in same room
    for (const [sid, meta] of this.socketUserMap.entries()) {
      if (meta.userId === userId && meta.roomCode === code && sid !== socket.id) {
        this.io.sockets.sockets.get(sid)?.leave(code);
        this.socketUserMap.delete(sid);
      }
    }

    const timer = room.disconnectTimers.get(userId);
    if (timer) {
      clearTimeout(timer);
      room.disconnectTimers.delete(userId);
    }

    player.isConnected = true;
    this.socketUserMap.set(socket.id, { userId, roomCode: code });
    socket.join(code);
    this.broadcastRoomState(room);
  }

  public handleSocketUpdateCar(
    socket: Socket,
    payload: { carId: string; customization: CarCustomization }
  ): void {
    const meta = this.socketUserMap.get(socket.id);
    if (!meta) return;
    const room = this.rooms.get(meta.roomCode);
    if (!room || room.status !== 'waiting') return;
    const p = room.players.find((x) => x.userId === meta.userId);
    if (!p) return;
    if (CAR_MAP[payload.carId]) {
      p.carId = payload.carId;
      p.customization = normalizeCustomization(payload.carId, payload.customization);
      this.broadcastRoomState(room);
    }
  }

  public handleToggleReady(socket: Socket, isReady: boolean): void {
    const meta = this.socketUserMap.get(socket.id);
    if (!meta) return;
    const room = this.rooms.get(meta.roomCode);
    if (!room || room.status !== 'waiting') return;
    const p = room.players.find((x) => x.userId === meta.userId);
    if (!p) return;
    p.isReady = isReady;
    this.broadcastRoomState(room);
  }

  public handleUpdateSettings(
    socket: Socket,
    patch: {
      mapId?: MapId;
      raceType?: MultiplayerRaceType;
      laps?: number;
      damageEnabled?: boolean;
    }
  ): void {
    const meta = this.socketUserMap.get(socket.id);
    if (!meta) return;
    const room = this.rooms.get(meta.roomCode);
    if (!room || room.hostUserId !== meta.userId || room.status !== 'waiting') return;
    if (patch.mapId && MAP_CONFIG_BY_ID[patch.mapId]) room.mapId = patch.mapId;
    if (patch.raceType) room.raceType = patch.raceType;
    if (patch.laps) room.laps = Math.max(1, Math.min(10, patch.laps));
    if (patch.damageEnabled !== undefined) room.damageEnabled = patch.damageEnabled;
    this.broadcastRoomState(room);
  }

  public handleStartRace(socket: Socket): void {
    const meta = this.socketUserMap.get(socket.id);
    if (!meta) return;
    const room = this.rooms.get(meta.roomCode);
    if (!room || room.hostUserId !== meta.userId || room.status !== 'waiting') return;

    const connected = room.players.filter((p) => p.isConnected);
    if (connected.length < 1) return;

    room.status = 'racing';
    room.finishCommitted = false;
    room.liveStates.clear();
    room.raceStartedAt = Date.now() + 3600;
    this.broadcastRoomState(room);
    this.io.to(room.roomCode).emit('race:start', {
      room: this.sanitizeRoom(room),
    });
  }

  public handleVehicleTelemetry(socket: Socket, state: NetVehicleState): void {
    const meta = this.socketUserMap.get(socket.id);
    if (!meta) return;
    const room = this.rooms.get(meta.roomCode);
    if (!room || room.status !== 'racing') return;

    const cleanState: NetVehicleState = { ...state, userId: meta.userId };
    room.liveStates.set(meta.userId, cleanState);
    socket.to(room.roomCode).emit('race:state', cleanState);

    if (cleanState.finished && !room.finishCommitted) {
      const connectedIds = room.players.filter((p) => p.isConnected).map((p) => p.userId);
      const allFinished = connectedIds.every((uid) => room.liveStates.get(uid)?.finished);
      if (allFinished || room.raceType === 'circuit') {
        // Wait briefly for trailing racers or finalize when all finished
        if (allFinished) {
          void this.finalizeMultiplayerRace(room);
        } else {
          setTimeout(() => {
            if (!room.finishCommitted && room.status === 'racing') {
              void this.finalizeMultiplayerRace(room);
            }
          }, 8000);
        }
      }
    }
  }

  public handleChatMessage(socket: Socket, text: string): void {
    const meta = this.socketUserMap.get(socket.id);
    if (!meta) return;
    const room = this.rooms.get(meta.roomCode);
    if (!room) return;
    const player = room.players.find((p) => p.userId === meta.userId);
    if (!player) return;

    this.io.to(room.roomCode).emit('room:chat', {
      id: crypto.randomUUID(),
      userId: player.userId,
      username: player.username,
      text: text.trim().slice(0, 180),
      createdAt: new Date().toISOString(),
    });
  }

  public handleDisconnect(socket: Socket): void {
    const meta = this.socketUserMap.get(socket.id);
    if (!meta) return;
    this.socketUserMap.delete(socket.id);

    const room = this.rooms.get(meta.roomCode);
    if (!room) return;
    const player = room.players.find((p) => p.userId === meta.userId);
    if (!player) return;

    player.isConnected = false;
    this.broadcastRoomState(room);

    // Grace period of 20 seconds for reconnect before removing seat
    const timer = setTimeout(() => {
      room.disconnectTimers.delete(meta.userId);
      const p = room.players.find((x) => x.userId === meta.userId);
      if (p && !p.isConnected) {
        this.removePlayerFromRoom(room, meta.userId);
      }
    }, 20000);
    room.disconnectTimers.set(meta.userId, timer);
  }

  public leaveRoom(userId: string, roomCode: string): void {
    const room = this.rooms.get(roomCode.toUpperCase());
    if (!room) return;
    const timer = room.disconnectTimers.get(userId);
    if (timer) {
      clearTimeout(timer);
      room.disconnectTimers.delete(userId);
    }
    this.removePlayerFromRoom(room, userId);
  }

  private removePlayerFromRoom(room: InternalRoom, userId: string): void {
    room.players = room.players.filter((p) => p.userId !== userId);
    room.liveStates.delete(userId);
    if (room.players.length === 0) {
      this.rooms.delete(room.roomCode);
      return;
    }

    // Host migration if host left
    if (room.hostUserId === userId) {
      room.hostUserId = room.players[0].userId;
      room.players[0].isHost = true;
      room.players[0].isReady = true;
    }
    this.broadcastRoomState(room);
  }

  private async finalizeMultiplayerRace(room: InternalRoom): Promise<void> {
    if (room.finishCommitted) return;
    room.finishCommitted = true;
    room.status = 'finished';

    const mapCfg = MAP_CONFIG_BY_ID[room.mapId];
    const ranked = [...room.players]
      .map((p) => {
        const st = room.liveStates.get(p.userId);
        return {
          player: p,
          progress: st?.totalProgress ?? 0,
          finishTimeMs: st?.finishTimeMs ?? 999999,
          bestLapMs: st?.bestLapMs ?? null,
          damage: st?.damage ?? 0,
        };
      })
      .sort((a, b) => b.progress - a.progress);

    const results: RaceResultEntry[] = [];
    for (let i = 0; i < ranked.length; i++) {
      const entry = ranked[i];
      const pos = i + 1;
      const reward = calculateRaceReward({
        mode: 'multiplayer',
        position: pos,
        totalRacers: ranked.length,
        lapsCompleted: room.laps,
        bestLapMs: entry.bestLapMs,
        parLapMs: mapCfg.parLapMs,
        damage: entry.damage,
      });

      await this.store.recordRaceResult({
        userId: entry.player.userId,
        mapId: room.mapId,
        gameMode: 'multiplayer',
        carId: entry.player.carId,
        position: pos,
        totalRacers: ranked.length,
        totalTimeMs: entry.finishTimeMs,
        bestLapMs: entry.bestLapMs,
        distanceKm: Number((mapCfg.lengthKm * room.laps).toFixed(2)),
        topSpeedKmh: 0,
        xpEarned: reward.xp,
        creditsEarned: reward.credits,
      });

      results.push({
        userId: entry.player.userId,
        username: entry.player.username,
        carId: entry.player.carId,
        carName: CAR_MAP[entry.player.carId]?.name ?? entry.player.carId,
        position: pos,
        totalTimeMs: entry.finishTimeMs,
        bestLapMs: entry.bestLapMs,
        xpEarned: reward.xp,
        creditsEarned: reward.credits,
      });
    }

    this.io.to(room.roomCode).emit('race:finished', { results });
    // Reset room back to waiting after race results so players can rematch
    setTimeout(() => {
      if (this.rooms.has(room.roomCode)) {
        room.status = 'waiting';
        room.players.forEach((p) => {
          p.isReady = p.isHost;
        });
        this.broadcastRoomState(room);
      }
    }, 6000);
  }

  private broadcastRoomState(room: InternalRoom): void {
    this.io.to(room.roomCode).emit('room:state', this.sanitizeRoom(room));
  }

  private sanitizeRoom(room: InternalRoom): RoomState {
    return {
      id: room.id,
      roomCode: room.roomCode,
      name: room.name,
      hostUserId: room.hostUserId,
      isPrivate: room.isPrivate,
      hasPassword: room.hasPassword,
      mapId: room.mapId,
      raceType: room.raceType,
      laps: room.laps,
      maxPlayers: room.maxPlayers,
      damageEnabled: room.damageEnabled,
      status: room.status,
      raceStartedAt: room.raceStartedAt,
      players: room.players,
      createdAt: room.createdAt,
    };
  }
}
