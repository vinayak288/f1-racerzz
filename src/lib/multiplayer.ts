import { io, Socket } from 'socket.io-client';
import {
  CarCustomization,
  MapId,
  MultiplayerRaceType,
  NetVehicleState,
  RaceResultEntry,
  RoomState,
} from '@shared/types';
import { RealtimeChannel } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from './supabase';

export interface ChatMsg {
  id: string;
  userId: string;
  username: string;
  text: string;
  createdAt: string;
}

export interface MultiplayerCallbacks {
  onRoomState: (room: RoomState) => void;
  onRaceStart: (room: RoomState) => void;
  onVehicleState: (state: NetVehicleState) => void;
  onRaceFinished: (results: RaceResultEntry[]) => void;
  onChat: (msg: ChatMsg) => void;
  onError: (message: string) => void;
}

function getWsUrl(): string {
  const configured = import.meta.env.VITE_MULTIPLAYER_WS_URL as string | undefined;
  if (configured && configured.trim().length > 0) return configured.trim();
  if (typeof window !== 'undefined' && window.location.hostname === 'localhost') {
    return 'http://localhost:4000';
  }
  return '';
}

export class MultiplayerClient {
  private socket: Socket | null = null;
  private supaChannel: RealtimeChannel | null = null;
  private callbacks: MultiplayerCallbacks;

  constructor(callbacks: MultiplayerCallbacks) {
    this.callbacks = callbacks;
  }

  public connect(token: string, roomCode: string): void {
    this.disconnect();
    const wsUrl = getWsUrl();

    if (wsUrl) {
      this.socket = io(wsUrl, {
        auth: { token },
        transports: ['websocket', 'polling'],
        reconnection: true,
        reconnectionAttempts: 10,
      });

      this.socket.on('connect', () => {
        this.socket?.emit('room:attach', { roomCode });
      });

      this.socket.on('connect_error', (err) => {
        this.callbacks.onError(err.message || 'Multiplayer connection failed');
      });

      this.socket.on('room:state', (room: RoomState) => this.callbacks.onRoomState(room));
      this.socket.on('race:start', (payload: { room: RoomState }) =>
        this.callbacks.onRaceStart(payload.room)
      );
      this.socket.on('race:state', (state: NetVehicleState) =>
        this.callbacks.onVehicleState(state)
      );
      this.socket.on('race:finished', (payload: { results: RaceResultEntry[] }) =>
        this.callbacks.onRaceFinished(payload.results)
      );
      this.socket.on('room:chat', (msg: ChatMsg) => this.callbacks.onChat(msg));
      this.socket.on('room:error', (payload: { message: string }) =>
        this.callbacks.onError(payload.message)
      );
      return;
    }

    // Supabase Realtime WebSocket Broadcast Fallback when dedicated server URL isn't set
    if (isSupabaseConfigured && supabase) {
      this.supaChannel = supabase
        .channel(`room:${roomCode}`)
        .on('broadcast', { event: 'room:state' }, ({ payload }) =>
          this.callbacks.onRoomState(payload as RoomState)
        )
        .on('broadcast', { event: 'race:start' }, ({ payload }) =>
          this.callbacks.onRaceStart(payload as RoomState)
        )
        .on('broadcast', { event: 'race:state' }, ({ payload }) =>
          this.callbacks.onVehicleState(payload as NetVehicleState)
        )
        .on('broadcast', { event: 'room:chat' }, ({ payload }) =>
          this.callbacks.onChat(payload as ChatMsg)
        )
        .subscribe();
    } else {
      this.callbacks.onError(
        'No external multiplayer server URL configured (VITE_MULTIPLAYER_WS_URL).'
      );
    }
  }

  public updateCar(carId: string, customization: CarCustomization): void {
    if (this.socket) {
      this.socket.emit('room:updateCar', { carId, customization });
    } else if (this.supaChannel) {
      void this.supaChannel.send({
        type: 'broadcast',
        event: 'room:updateCar',
        payload: { carId, customization },
      });
    }
  }

  public setReady(isReady: boolean): void {
    if (this.socket) {
      this.socket.emit('room:ready', { isReady });
    } else if (this.supaChannel) {
      void this.supaChannel.send({
        type: 'broadcast',
        event: 'room:ready',
        payload: { isReady },
      });
    }
  }

  public updateSettings(patch: {
    mapId?: MapId;
    raceType?: MultiplayerRaceType;
    laps?: number;
    damageEnabled?: boolean;
  }): void {
    if (this.socket) {
      this.socket.emit('room:settings', patch);
    } else if (this.supaChannel) {
      void this.supaChannel.send({
        type: 'broadcast',
        event: 'room:settings',
        payload: patch,
      });
    }
  }

  public startRace(): void {
    if (this.socket) {
      this.socket.emit('room:start');
    } else if (this.supaChannel) {
      void this.supaChannel.send({
        type: 'broadcast',
        event: 'race:start',
        payload: {},
      });
    }
  }

  public sendChat(text: string): void {
    if (this.socket) {
      this.socket.emit('room:chat', { text });
    } else if (this.supaChannel) {
      void this.supaChannel.send({
        type: 'broadcast',
        event: 'room:chat',
        payload: { id: crypto.randomUUID(), username: 'Driver', text, createdAt: new Date().toISOString() },
      });
    }
  }

  public sendVehicleState(state: NetVehicleState): void {
    if (this.socket?.connected) {
      this.socket.emit('race:state', state);
    } else if (this.supaChannel) {
      void this.supaChannel.send({
        type: 'broadcast',
        event: 'race:state',
        payload: state,
      });
    }
  }

  public disconnect(): void {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
    if (this.supaChannel && supabase) {
      void supabase.removeChannel(this.supaChannel);
      this.supaChannel = null;
    }
  }
}
