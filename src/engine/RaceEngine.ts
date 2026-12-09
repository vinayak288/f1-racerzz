import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import {
  AudioSettings,
  CameraMode,
  CarCustomization,
  CarSpec,
  GameMode,
  GraphicsSettings,
  HudTelemetry,
  MapConfig,
  NetVehicleState,
  RaceResultEntry,
} from '@shared/types';
import { CAR_MAP, getDefaultCustomization } from '@shared/cars';
import {
  TrackSplineData,
  findClosestSample,
  getGridSlotTransform,
} from '@shared/trackMath';
import { CarMeshRig, buildCarMesh } from './CarMeshBuilder';
import { VehicleInput, VehiclePhysics } from './VehiclePhysics';
import { BuiltTrack, buildTrackWorld } from './TrackBuilder';
import { ParticleSystem } from './ParticleSystem';
import { SoundEngine } from './SoundEngine';

export interface RacerSetup {
  id: string;
  name: string;
  carSpec: CarSpec;
  customization: CarCustomization;
  isLocal: boolean;
  isAI: boolean;
  slotIndex: number;
}

export interface RaceEngineConfig {
  container: HTMLElement;
  map: MapConfig;
  mode: GameMode;
  totalLaps: number;
  damageEnabled: boolean;
  racers: RacerSetup[];
  graphics: GraphicsSettings;
  audio: AudioSettings;
  personalBestLapMs: number | null;
  onTelemetry: (hud: HudTelemetry) => void;
  onPauseToggle: () => void;
  onRaceFinish: (payload: {
    results: RaceResultEntry[];
    distanceKm: number;
    topSpeedKmh: number;
    localDamage: number;
  }) => void;
  onSendNetState?: (state: NetVehicleState) => void;
}

interface ActiveRacer {
  setup: RacerSetup;
  physics?: VehiclePhysics;
  meshRig: CarMeshRig;
  kinematicBody?: RAPIER.RigidBody;
  kinematicColliderHandle?: number;
  // Remote interpolation targets
  targetPos: THREE.Vector3;
  targetQuat: THREE.Quaternion;
  remoteState?: NetVehicleState;
  // Race progress
  sampleIndex: number;
  sectorMask: number; // bitmask 1 (0.25), 2 (0.50), 4 (0.75)
  lap: number;
  trackProgress: number;
  totalProgress: number;
  lapStartMs: number;
  bestLapMs: number | null;
  lastLapDeltaMs: number | null;
  finished: boolean;
  finishTimeMs: number | null;
  aiLaneOffset: number;
  driftScore: number;
}

const CAMERA_ORDER: CameraMode[] = ['chase', 'cockpit', 'hood', 'cinematic'];
let rapierInitPromise: Promise<void> | null = null;

function ensureRapierReady(): Promise<void> {
  if (!rapierInitPromise) {
    rapierInitPromise = RAPIER.init();
  }
  return rapierInitPromise;
}

export class RaceEngine {
  private readonly cfg: RaceEngineConfig;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly sound = new SoundEngine();

  private world!: RAPIER.World;
  private eventQueue!: RAPIER.EventQueue;
  private track!: BuiltTrack;
  private particles!: ParticleSystem;
  private racers: ActiveRacer[] = [];
  private localRacer!: ActiveRacer;
  private colliderOwnerMap = new Map<number, ActiveRacer>();

  private animId = 0;
  private destroyed = false;
  private paused = false;
  private cameraMode: CameraMode = 'chase';
  private cameraPos = new THREE.Vector3();
  private cameraLook = new THREE.Vector3();
  private camShake = 0;

  // Timing & countdown
  private countdownElapsed = 0;
  private countdownDuration = 3.6;
  private countdownActive = true;
  private lastCountdownBeep = -1;
  private raceStartPerf = 0;
  private raceElapsedMs = 0;
  private raceFinishedEmitted = false;
  private lastNetSend = 0;

  // Player metrics
  private totalDistanceMeters = 0;
  private topSpeedKmh = 0;
  private lastPosForDist = new THREE.Vector3();

  // Inputs
  private keys = new Set<string>();
  private touchInput: Partial<VehicleInput> = {};
  private resizeObserver: ResizeObserver;
  private lastFrameTime = 0;
  private physicsAccumulator = 0;

  constructor(cfg: RaceEngineConfig) {
    this.cfg = cfg;

    this.scene = new THREE.Scene();
    const w = Math.max(cfg.container.clientWidth, 320);
    const h = Math.max(cfg.container.clientHeight, 240);
    this.camera = new THREE.PerspectiveCamera(68, w / h, 0.15, 1600);

    const highQ = cfg.graphics.quality === 'high' || cfg.graphics.quality === 'ultra';
    this.renderer = new THREE.WebGLRenderer({
      antialias: cfg.graphics.quality !== 'low',
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(w, h);
    const maxPr =
      cfg.graphics.quality === 'ultra'
        ? 2
        : cfg.graphics.quality === 'high'
          ? 1.5
          : 1;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, maxPr));
    this.renderer.shadowMap.enabled = cfg.graphics.shadows && cfg.graphics.quality !== 'low';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = cfg.map.isNight ? 1.25 : 1.08;

    cfg.container.innerHTML = '';
    cfg.container.appendChild(this.renderer.domElement);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(cfg.container);

    window.addEventListener('resize', this.onWindowResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('pointerdown', this.unlockAudio, { passive: true });
  }

  private onWindowResize = (): void => {
    this.handleResize();
  };

  public async init(): Promise<void> {
    await ensureRapierReady();
    if (this.destroyed) return;

    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    this.eventQueue = new RAPIER.EventQueue(true);

    const highQ = this.cfg.graphics.quality === 'high' || this.cfg.graphics.quality === 'ultra';
    this.track = buildTrackWorld(this.scene, this.world, this.cfg.map, highQ);
    this.particles = new ParticleSystem(this.scene);

    // Free roam skips countdown
    if (this.cfg.mode === 'free_roam') {
      this.countdownActive = false;
      this.raceStartPerf = performance.now();
    }

    // Spawn all racers on starting grid
    for (const setup of this.cfg.racers) {
      const slot = getGridSlotTransform(
        this.track.spline,
        setup.slotIndex,
        this.cfg.map.roadWidth
      );
      const meshRig = buildCarMesh(setup.carSpec, setup.customization, {
        withHeadlights: setup.isLocal && this.cfg.map.isNight,
      });
      this.scene.add(meshRig.root);

      let physics: VehiclePhysics | undefined;
      let kinematicBody: RAPIER.RigidBody | undefined;
      let kinematicColliderHandle: number | undefined;

      if (setup.isLocal || setup.isAI) {
        physics = new VehiclePhysics(
          this.world,
          setup.carSpec,
          slot.position,
          slot.yaw,
          this.track.groundHandles
        );
      } else {
        // Remote networked player gets a kinematic collider so local cars physically collide with them!
        const [bw, bh, bl] = setup.carSpec.physics.bodySize;
        kinematicBody = this.world.createRigidBody(
          RAPIER.RigidBodyDesc.kinematicPositionBased()
            .setTranslation(slot.position.x, slot.position.y, slot.position.z)
            .setRotation({
              x: 0,
              y: Math.sin(slot.yaw * 0.5),
              z: 0,
              w: Math.cos(slot.yaw * 0.5),
            })
        );
        const col = this.world.createCollider(
          RAPIER.ColliderDesc.cuboid(bw * 0.45, bh * 0.38, bl * 0.46).setRestitution(0.25),
          kinematicBody
        );
        kinematicColliderHandle = col.handle;
      }

      const closest = findClosestSample(this.track.spline, slot.position);
      const active: ActiveRacer = {
        setup,
        physics,
        meshRig,
        kinematicBody,
        kinematicColliderHandle,
        targetPos: new THREE.Vector3(slot.position.x, slot.position.y, slot.position.z),
        targetQuat: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, slot.yaw, 0)),
        sampleIndex: closest.index,
        sectorMask: 0,
        lap: 1,
        trackProgress: closest.sample.t,
        totalProgress: 0, // behind start line initially until crossing t=0
        lapStartMs: 0,
        bestLapMs: null,
        lastLapDeltaMs: null,
        finished: false,
        finishTimeMs: null,
        aiLaneOffset: ((setup.slotIndex % 3) - 1) * 2.4,
        driftScore: 0,
      };

      if (physics) {
        this.colliderOwnerMap.set(physics.collider.handle, active);
      }
      if (kinematicColliderHandle !== undefined) {
        this.colliderOwnerMap.set(kinematicColliderHandle, active);
      }

      this.racers.push(active);
      if (setup.isLocal) {
        this.localRacer = active;
        this.lastPosForDist.set(slot.position.x, slot.position.y, slot.position.z);
        this.sound.init(setup.carSpec.engineProfile, this.cfg.audio);
      }
    }

    // Initialize camera behind local car
    const startT = this.localRacer.physics!.body.translation();
    this.cameraPos.set(startT.x, startT.y + 5, startT.z - 12);
    this.cameraLook.set(startT.x, startT.y + 1, startT.z);

    this.handleResize();
    this.lastFrameTime = performance.now();
    this.loop(this.lastFrameTime);
  }

  public setPaused(val: boolean): void {
    this.paused = val;
    if (!val) {
      this.lastFrameTime = performance.now();
    }
  }

  public cycleCamera(): void {
    const idx = CAMERA_ORDER.indexOf(this.cameraMode);
    this.cameraMode = CAMERA_ORDER[(idx + 1) % CAMERA_ORDER.length];
  }

  public resetLocalVehicle(): void {
    if (!this.localRacer?.physics || this.countdownActive) return;
    this.localRacer.sampleIndex = this.localRacer.physics.resetToTrack(
      this.track.spline,
      this.localRacer.sampleIndex
    );
  }

  public setTouchInput(partial: Partial<VehicleInput>): void {
    this.touchInput = { ...this.touchInput, ...partial };
  }

  public updateAudioSettings(audio: AudioSettings): void {
    this.sound.updateSettings(audio);
  }

  public applyRemoteState(state: NetVehicleState): void {
    const racer = this.racers.find((r) => r.setup.id === state.userId && !r.setup.isLocal);
    if (!racer) return;
    racer.targetPos.set(state.position[0], state.position[1], state.position[2]);
    racer.targetQuat.set(
      state.quaternion[0],
      state.quaternion[1],
      state.quaternion[2],
      state.quaternion[3]
    );
    racer.remoteState = state;
    racer.lap = state.lap;
    racer.trackProgress = state.trackProgress;
    racer.totalProgress = state.totalProgress;
    racer.finished = state.finished;
    racer.finishTimeMs = state.finishTimeMs;
    racer.bestLapMs = state.bestLapMs;
  }

  private unlockAudio = (): void => {
    this.sound.unlock();
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    this.sound.unlock();
    const code = e.code;
    this.keys.add(code);

    if (code === 'KeyC' && !e.repeat) {
      this.cycleCamera();
    } else if (code === 'KeyR' && !e.repeat) {
      this.resetLocalVehicle();
    } else if (code === 'Escape' && !e.repeat) {
      this.cfg.onPauseToggle();
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private getLocalInput(): VehicleInput {
    const up = this.keys.has('KeyW') || this.keys.has('ArrowUp');
    const down = this.keys.has('KeyS') || this.keys.has('ArrowDown');
    const left = this.keys.has('KeyA') || this.keys.has('ArrowLeft');
    const right = this.keys.has('KeyD') || this.keys.has('ArrowRight');
    const handbrake = this.keys.has('Space') || Boolean(this.touchInput.handbrake);
    const nitro =
      this.keys.has('ShiftLeft') ||
      this.keys.has('ShiftRight') ||
      Boolean(this.touchInput.nitro);

    const keySteer = (left ? 1 : 0) - (right ? 1 : 0);
    const steer =
      this.touchInput.steer !== undefined && Math.abs(this.touchInput.steer) > 0.05
        ? this.touchInput.steer
        : keySteer;

    return {
      throttle: Math.max(up ? 1 : 0, this.touchInput.throttle ?? 0),
      brake: Math.max(down ? 1 : 0, this.touchInput.brake ?? 0),
      steer: Math.max(-1, Math.min(1, steer)),
      handbrake,
      nitro,
    };
  }

  private computeAIInput(racer: ActiveRacer): VehicleInput {
    const phys = racer.physics!;
    const pos = phys.body.translation();
    const rot = phys.body.rotation();
    const n = this.track.spline.samples.length;

    const closest = findClosestSample(this.track.spline, pos, racer.sampleIndex);
    racer.sampleIndex = closest.index;

    const speedMs = Math.max(8, phys.speedKmh / 3.6);
    const lookAheadSamples = Math.round(6 + speedMs * 0.28);
    const targetSample = this.track.spline.samples[(closest.index + lookAheadSamples) % n];

    // Target point with lane offset
    const tx = targetSample.point.x + targetSample.right.x * racer.aiLaneOffset;
    const tz = targetSample.point.z + targetSample.right.z * racer.aiLaneOffset;

    const dx = tx - pos.x;
    const dz = tz - pos.z;

    // Car forward vector (+Z rotated by body quaternion)
    const fwdX = 2 * (rot.x * rot.z + rot.w * rot.y);
    const fwdZ = 1 - 2 * (rot.x * rot.x + rot.y * rot.y);
    // Car left vector (+X rotated by body quaternion)
    const leftX = 1 - 2 * (rot.y * rot.y + rot.z * rot.z);
    const leftZ = 2 * (rot.x * rot.z - rot.w * rot.y);

    const fwdDot = dx * fwdX + dz * fwdZ;
    const leftDot = dx * leftX + dz * leftZ;
    const angleErr = Math.atan2(leftDot, Math.max(0.1, fwdDot));

    const steer = Math.max(-1, Math.min(1, angleErr * 1.9));

    // Check upcoming corner sharpness to brake smoothly before hairpins
    const cornerSample = this.track.spline.samples[(closest.index + lookAheadSamples + 8) % n];
    const curvDot =
      closest.sample.tangent.x * cornerSample.tangent.x +
      closest.sample.tangent.z * cornerSample.tangent.z;
    const needsBrake = curvDot < 0.72 && phys.speedKmh > 135;

    return {
      throttle: needsBrake ? 0.15 : 0.94,
      brake: needsBrake ? 0.85 : 0,
      steer,
      handbrake: false,
      nitro: curvDot > 0.97 && phys.speedKmh > 110 && phys.nitro > 45,
    };
  }

  private loop = (now: number): void => {
    if (this.destroyed) return;
    this.animId = requestAnimationFrame(this.loop);

    const rawDt = Math.min(0.085, Math.max(0.001, (now - this.lastFrameTime) / 1000));
    this.lastFrameTime = now;

    if (this.paused) {
      this.sound.updateTelemetry({
        rpm: 900,
        redlineRpm: 8000,
        throttle: 0,
        gear: 1,
        slipRatio: 0,
        nitroActive: false,
        paused: true,
      });
      this.renderer.render(this.scene, this.camera);
      return;
    }

    // Countdown light sequence
    if (this.countdownActive) {
      this.countdownElapsed += rawDt;
      const stepIdx = Math.floor(this.countdownElapsed / 0.72);
      this.track.startLights.forEach((mesh, idx) => {
        const mat = mesh.material as THREE.MeshStandardMaterial;
        mat.emissiveIntensity = idx <= stepIdx && this.countdownElapsed < 3.55 ? 3.5 : 0;
      });
      const beepNum = Math.floor(this.countdownElapsed);
      if (beepNum > this.lastCountdownBeep && beepNum <= 3) {
        this.lastCountdownBeep = beepNum;
        this.sound.playCountdownBeep(beepNum === 3);
      }
      if (this.countdownElapsed >= this.countdownDuration) {
        this.countdownActive = false;
        this.raceStartPerf = performance.now();
        this.track.startLights.forEach((m) => {
          (m.material as THREE.MeshStandardMaterial).emissiveIntensity = 0;
        });
      }
    } else {
      this.raceElapsedMs = performance.now() - this.raceStartPerf;
    }

    // Fixed-timestep physics stepping (60Hz)
    const fixedDt = 1 / 60;
    this.physicsAccumulator += rawDt;
    const localInput = this.getLocalInput();

    while (this.physicsAccumulator >= fixedDt) {
      this.physicsAccumulator -= fixedDt;

      // Update ambient traffic kinematic bodies
      this.track.update(fixedDt, now * 0.001);

      for (const racer of this.racers) {
        if (racer.physics) {
          if (this.countdownActive) {
            racer.physics.holdAtStart(racer.setup.isLocal ? localInput.throttle : 0.25);
          } else {
            const inp = racer.setup.isLocal
              ? racer.finished
                ? this.computeAIInput(racer)
                : localInput
              : this.computeAIInput(racer);

            racer.physics.step(
              fixedDt,
              inp,
              this.cfg.map.surfaceGrip,
              this.cfg.damageEnabled
            );
          }
        } else if (racer.kinematicBody) {
          racer.kinematicBody.setNextKinematicTranslation(racer.targetPos);
          racer.kinematicBody.setNextKinematicRotation(racer.targetQuat);
        }
      }

      this.world.step(this.eventQueue);
      this.processCollisions();
    }

    // Sync meshes, wheels, particles, pit repair, lap progression
    for (const racer of this.racers) {
      this.syncRacerVisuals(racer, rawDt, racer.setup.isLocal ? localInput : undefined);
      if (!this.countdownActive) {
        this.updateLapProgress(racer);
      }
    }

    // Pit lane repair on Racing Circuit
    if (this.track.pitZoneCenter && this.localRacer.physics) {
      const pPos = this.localRacer.physics.body.translation();
      const dist = Math.hypot(
        pPos.x - this.track.pitZoneCenter.x,
        pPos.z - this.track.pitZoneCenter.z
      );
      if (dist < 16 && this.localRacer.physics.damage > 0) {
        this.localRacer.physics.damage = Math.max(
          0,
          this.localRacer.physics.damage - rawDt * 45
        );
      }
    }

    // Track distance & top speed
    if (!this.countdownActive && this.localRacer.physics) {
      const lp = this.localRacer.physics.body.translation();
      const deltaD = Math.hypot(
        lp.x - this.lastPosForDist.x,
        lp.z - this.lastPosForDist.z
      );
      if (deltaD < 25) this.totalDistanceMeters += deltaD;
      this.lastPosForDist.set(lp.x, lp.y, lp.z);
      this.topSpeedKmh = Math.max(this.topSpeedKmh, this.localRacer.physics.speedKmh);
    }

    // Particle FX
    if (this.cfg.graphics.particles) {
      this.particles.update(rawDt);
    }

    // Update sound engine for local player
    const lp = this.localRacer.physics!;
    this.sound.updateTelemetry({
      rpm: lp.rpm,
      redlineRpm: lp.spec.physics.redlineRpm,
      throttle: this.countdownActive ? localInput.throttle * 0.5 : localInput.throttle,
      gear: lp.gear,
      slipRatio: lp.slipRatio,
      nitroActive: lp.nitroActive,
      paused: false,
    });

    // Broadcast network vehicle state at ~20Hz in multiplayer
    if (this.cfg.mode === 'multiplayer' && this.cfg.onSendNetState && now - this.lastNetSend >= 48) {
      this.lastNetSend = now;
      const p = lp.body.translation();
      const q = lp.body.rotation();
      const v = lp.body.linvel();
      const av = lp.body.angvel();
      this.cfg.onSendNetState({
        userId: this.localRacer.setup.id,
        carId: this.localRacer.setup.carSpec.id,
        customization: this.localRacer.setup.customization,
        position: [p.x, p.y, p.z],
        quaternion: [q.x, q.y, q.z, q.w],
        velocity: [v.x, v.y, v.z],
        angularVelocity: [av.x, av.y, av.z],
        steerAngle: lp.steerAngle,
        wheelRotation: lp.controller.wheelRotation(0) ?? 0,
        speedKmh: lp.speedKmh,
        rpm: lp.rpm,
        gear: lp.gear,
        braking: localInput.brake > 0.1,
        nitroActive: lp.nitroActive,
        drifting: lp.drifting,
        damage: lp.damage,
        lap: this.localRacer.lap,
        trackProgress: this.localRacer.trackProgress,
        totalProgress: this.localRacer.totalProgress,
        finished: this.localRacer.finished,
        finishTimeMs: this.localRacer.finishTimeMs,
        bestLapMs: this.localRacer.bestLapMs,
        timestamp: Date.now(),
      });
    }

    this.updateCamera(rawDt, now * 0.001);
    this.emitHudTelemetry();

    this.renderer.render(this.scene, this.camera);
  };

  private processCollisions(): void {
    this.eventQueue.drainContactForceEvents((event) => {
      const mag = event.totalForceMagnitude();
      if (mag < 3200) return;

      const c1 = event.collider1();
      const c2 = event.collider2();
      const r1 = this.colliderOwnerMap.get(c1);
      const r2 = this.colliderOwnerMap.get(c2);

      const intensity = Math.min(1, (mag - 3000) / 14000);
      if (r1?.setup.isLocal || r2?.setup.isLocal) {
        this.sound.playCollision(intensity);
        this.camShake = Math.min(0.65, this.camShake + intensity * 0.45);
      }

      [r1, r2].forEach((r) => {
        if (!r?.physics) return;
        if (this.cfg.damageEnabled) {
          r.physics.applyCollisionDamage(intensity * 4.5);
        }
        if (this.cfg.graphics.particles) {
          const p = r.physics.body.translation();
          this.particles.spawnSparks(p.x, p.y + 0.4, p.z, 14);
        }
      });
    });

    this.eventQueue.drainCollisionEvents(() => {});
  }

  private syncRacerVisuals(racer: ActiveRacer, dt: number, localInput?: VehicleInput): void {
    if (racer.physics) {
      const phys = racer.physics;
      const pos = phys.body.translation();
      const rot = phys.body.rotation();

      racer.meshRig.root.position.set(pos.x, pos.y, pos.z);
      racer.meshRig.root.quaternion.set(rot.x, rot.y, rot.z, rot.w);

      // Animate suspension wheel vertical offset, steering, and spin
      for (let i = 0; i < 4; i++) {
        const w = racer.meshRig.wheels[i];
        const suspLen = phys.controller.wheelSuspensionLength(i);
        const restLen = phys.spec.physics.suspensionRestLen;
        if (suspLen !== null) {
          w.steerPivot.position.y = w.restPos.y - (suspLen - restLen) * 0.7;
        }
        if (i < 2) {
          w.steerPivot.rotation.y = phys.controller.wheelSteering(i) ?? 0;
        }
        const wRot = phys.controller.wheelRotation(i) ?? 0;
        w.spinGroup.rotation.x = wRot;
      }

      // Brake tail lights & nitro flame cones
      const isBraking = localInput ? localInput.brake > 0.1 || localInput.handbrake : false;
      racer.meshRig.tailLightsMat.emissiveIntensity = isBraking ? 4.8 : 1.4;
      racer.meshRig.nitroFlames.forEach((flame) => {
        flame.visible = phys.nitroActive;
        if (phys.nitroActive) {
          flame.scale.setScalar(0.85 + Math.random() * 0.45);
        }
      });

      // Drift score & Tire smoke / Desert dust / Nitro particles
      if (phys.drifting) {
        racer.driftScore += Math.round(phys.speedKmh * dt * 0.8);
      }

      if (this.cfg.graphics.particles) {
        if (phys.drifting && phys.speedKmh > 35) {
          for (const wi of [2, 3]) {
            const wp = new THREE.Vector3();
            racer.meshRig.wheels[wi].steerPivot.getWorldPosition(wp);
            this.particles.spawnSmoke(wp.x, wp.y - 0.15, wp.z, 0xe2e8f0, 1);
          }
        }
        if (this.cfg.map.hasDust && phys.speedKmh > 45) {
          const wp = new THREE.Vector3();
          racer.meshRig.wheels[2].steerPivot.getWorldPosition(wp);
          this.particles.spawnDust(wp.x, wp.y - 0.1, wp.z);
        }
        if (phys.nitroActive) {
          const wp = new THREE.Vector3();
          racer.meshRig.nitroFlames[0].getWorldPosition(wp);
          const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(racer.meshRig.root.quaternion);
          this.particles.spawnNitro(wp.x, wp.y, wp.z, fwd.x, fwd.z);
        }
      }
    } else {
      // Smoothly interpolate remote networked racer
      racer.meshRig.root.position.lerp(racer.targetPos, Math.min(1, dt * 14));
      racer.meshRig.root.quaternion.slerp(racer.targetQuat, Math.min(1, dt * 14));

      if (racer.remoteState) {
        racer.meshRig.wheels.forEach((w, i) => {
          if (i < 2) w.steerPivot.rotation.y = racer.remoteState!.steerAngle;
          w.spinGroup.rotation.x = racer.remoteState!.wheelRotation;
        });
        racer.meshRig.tailLightsMat.emissiveIntensity = racer.remoteState.braking ? 4.8 : 1.4;
        racer.meshRig.nitroFlames.forEach((f) => (f.visible = racer.remoteState!.nitroActive));
      }
    }
  }

  private updateLapProgress(racer: ActiveRacer): void {
    if (!racer.physics || racer.finished) return;
    const pos = racer.physics.body.translation();
    const prevT = racer.trackProgress;
    const closest = findClosestSample(this.track.spline, pos, racer.sampleIndex);
    racer.sampleIndex = closest.index;
    const currT = closest.sample.t;
    racer.trackProgress = currT;

    // Sector checkpoints (prevents reverse-crossing start line)
    if (currT > 0.2 && currT < 0.35) racer.sectorMask |= 1;
    if (currT > 0.45 && currT < 0.65 && (racer.sectorMask & 1)) racer.sectorMask |= 2;
    if (currT > 0.72 && currT < 0.92 && (racer.sectorMask & 2)) racer.sectorMask |= 4;

    // Detect finish line cross (prevT > 0.85 -> currT < 0.15)
    if (prevT > 0.85 && currT < 0.15 && racer.sectorMask === 7) {
      const lapDuration = this.raceElapsedMs - racer.lapStartMs;
      if (lapDuration > 8000) {
        if (racer.bestLapMs === null || lapDuration < racer.bestLapMs) {
          racer.bestLapMs = lapDuration;
        }
        const reference = this.cfg.personalBestLapMs ?? this.cfg.map.parLapMs;
        racer.lastLapDeltaMs = lapDuration - reference;
        racer.lapStartMs = this.raceElapsedMs;
        racer.sectorMask = 0;

        if (this.cfg.mode !== 'free_roam' && this.cfg.mode !== 'time_trial' && racer.lap >= this.cfg.totalLaps) {
          racer.finished = true;
          racer.finishTimeMs = this.raceElapsedMs;
          if (racer.setup.isLocal && !this.raceFinishedEmitted) {
            this.finishRaceNow();
          }
        } else {
          racer.lap++;
        }
      }
    }

    // Calculate continuous race progress for live standings
    const effectiveProgress =
      racer.lap === 1 && currT > 0.85 && racer.sectorMask === 0
        ? currT - 1 // still on starting grid behind line
        : racer.lap - 1 + currT;
    racer.totalProgress = racer.finished ? this.cfg.totalLaps + 100 - (racer.finishTimeMs ?? 0) * 0.0001 : effectiveProgress;
  }

  private finishRaceNow(): void {
    this.raceFinishedEmitted = true;
    const sorted = [...this.racers].sort((a, b) => b.totalProgress - a.totalProgress);
    const localPos = sorted.findIndex((r) => r.setup.isLocal) + 1;
    this.sound.playFinishStinger(localPos === 1);

    const results: RaceResultEntry[] = sorted.map((r, idx) => ({
      userId: r.setup.id,
      username: r.setup.name,
      carId: r.setup.carSpec.id,
      carName: r.setup.carSpec.name,
      position: idx + 1,
      totalTimeMs: r.finishTimeMs ?? Math.round(this.raceElapsedMs + idx * 1400),
      bestLapMs: r.bestLapMs,
      xpEarned: 0,
      creditsEarned: 0,
      isAI: r.setup.isAI,
    }));

    this.cfg.onRaceFinish({
      results,
      distanceKm: Number((this.totalDistanceMeters / 1000).toFixed(2)),
      topSpeedKmh: Math.round(this.topSpeedKmh),
      localDamage: Math.round(this.localRacer.physics?.damage ?? 0),
    });
  }

  private updateCamera(dt: number, elapsedSec: number): void {
    const rig = this.localRacer.meshRig.root;
    const pos = rig.position;
    const quat = rig.quaternion;
    const speedKmh = this.localRacer.physics?.speedKmh ?? 0;

    // Dynamic FOV punch
    if (this.cfg.graphics.dynamicFov) {
      const targetFov =
        66 + Math.min(18, speedKmh * 0.05) + (this.localRacer.physics?.nitroActive ? 8 : 0);
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 6);
      this.camera.updateProjectionMatrix();
    }

    if (this.countdownActive) {
      // Cinematic grid intro sweep
      const angle = elapsedSec * 0.75;
      const offset = new THREE.Vector3(Math.sin(angle) * 6.5, 2.5, Math.cos(angle) * 6.5);
      this.camera.position.copy(pos).add(offset);
      this.camera.lookAt(pos.x, pos.y + 0.8, pos.z);
      return;
    }

    let desiredPos = new THREE.Vector3();
    let desiredLook = new THREE.Vector3();

    if (this.cameraMode === 'chase') {
      const offset = new THREE.Vector3(0, 2.7, -6.8).applyQuaternion(quat);
      desiredPos.copy(pos).add(offset);
      const lookFwd = new THREE.Vector3(0, 1.0, 9).applyQuaternion(quat);
      desiredLook.copy(pos).add(lookFwd);

      this.cameraPos.lerp(desiredPos, Math.min(1, dt * 8.5));
      this.cameraLook.lerp(desiredLook, Math.min(1, dt * 12));
    } else if (this.cameraMode === 'hood') {
      const offset = new THREE.Vector3(0, 1.15, 0.95).applyQuaternion(quat);
      desiredPos.copy(pos).add(offset);
      const lookFwd = new THREE.Vector3(0, 0.95, 22).applyQuaternion(quat);
      desiredLook.copy(pos).add(lookFwd);
      this.cameraPos.copy(desiredPos);
      this.cameraLook.copy(desiredLook);
    } else if (this.cameraMode === 'cockpit') {
      const offset = new THREE.Vector3(0, 1.18, -0.15).applyQuaternion(quat);
      desiredPos.copy(pos).add(offset);
      const lookFwd = new THREE.Vector3(0, 1.05, 22).applyQuaternion(quat);
      desiredLook.copy(pos).add(lookFwd);
      this.cameraPos.copy(desiredPos);
      this.cameraLook.copy(desiredLook);
    } else {
      // Cinematic orbiting/sweeping chase angle
      const sideAngle = Math.sin(elapsedSec * 0.45) * 4.5;
      const offset = new THREE.Vector3(sideAngle, 4.4, -9.5).applyQuaternion(quat);
      desiredPos.copy(pos).add(offset);
      desiredLook.copy(pos).add(new THREE.Vector3(0, 1.0, 6).applyQuaternion(quat));
      this.cameraPos.lerp(desiredPos, Math.min(1, dt * 5));
      this.cameraLook.lerp(desiredLook, Math.min(1, dt * 8));
    }

    this.camera.position.copy(this.cameraPos);
    if (this.camShake > 0.01) {
      this.camera.position.x += (Math.random() - 0.5) * this.camShake;
      this.camera.position.y += (Math.random() - 0.5) * this.camShake;
      this.camShake *= 0.85;
    }
    this.camera.lookAt(this.cameraLook);
  }

  private emitHudTelemetry(): void {
    const lp = this.localRacer.physics!;
    const sorted = [...this.racers].sort((a, b) => b.totalProgress - a.totalProgress);
    const localPosIdx = sorted.findIndex((r) => r.setup.isLocal) + 1;

    let countdownText: string | null = null;
    if (this.countdownActive) {
      if (this.countdownElapsed < 1.0) countdownText = '3';
      else if (this.countdownElapsed < 2.0) countdownText = '2';
      else if (this.countdownElapsed < 3.0) countdownText = '1';
      else countdownText = 'GO!';
    }

    this.cfg.onTelemetry({
      speedKmh: Math.round(lp.speedKmh),
      rpm: Math.round(lp.rpm),
      redlineRpm: lp.spec.physics.redlineRpm,
      gear: lp.gear,
      nitro: Math.round(lp.nitro),
      nitroActive: lp.nitroActive,
      damage: Math.round(lp.damage),
      lap: Math.min(this.cfg.totalLaps, this.localRacer.lap),
      totalLaps: this.cfg.totalLaps,
      position: localPosIdx,
      totalRacers: this.racers.length,
      raceTimeMs: Math.round(this.raceElapsedMs),
      currentLapMs: Math.max(0, Math.round(this.raceElapsedMs - this.localRacer.lapStartMs)),
      bestLapMs: this.localRacer.bestLapMs,
      lastLapDeltaMs: this.localRacer.lastLapDeltaMs,
      drifting: lp.drifting,
      driftScore: this.localRacer.driftScore,
      cameraMode: this.cameraMode,
      countdownText,
      minimapRacers: this.racers.map((r) => ({
        id: r.setup.id,
        name: r.setup.name,
        x: r.meshRig.root.position.x,
        z: r.meshRig.root.position.z,
        isLocal: r.setup.isLocal,
        color: r.setup.isLocal ? '#00d2ff' : r.setup.customization.paintColor,
      })),
      standings: sorted.map((r, i) => ({
        id: r.setup.id,
        name: r.setup.name,
        carName: r.setup.carSpec.name,
        position: i + 1,
        lap: r.lap,
        totalProgress: r.totalProgress,
        isLocal: r.setup.isLocal,
        finished: r.finished,
        gapMs: i === 0 ? 0 : Math.round((sorted[0].totalProgress - r.totalProgress) * 45000),
      })),
    });
  }

  public getSpline(): TrackSplineData {
    return this.track.spline;
  }

  private handleResize(): void {
    const w = Math.max(this.cfg.container.clientWidth, 320);
    const h = Math.max(this.cfg.container.clientHeight, 240);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  public dispose(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.animId);
    this.resizeObserver.disconnect();
    window.removeEventListener('resize', this.onWindowResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('pointerdown', this.unlockAudio);
    this.sound.dispose();
    this.particles?.dispose();
    this.track?.dispose();
    this.racers.forEach((r) => r.meshRig.dispose());
    this.eventQueue?.free();
    this.world?.free();
    this.renderer.dispose();
  }
}

export function buildAISetupList(
  map: MapConfig,
  playerCarId: string,
  count: number
): RacerSetup[] {
  const aiNames = [
    'M. Rossi',
    'K. Takahashi',
    'L. Vance',
    'S. Lindqvist',
    'A. Leclerc',
    'R. Sterling',
    'D. Mercer',
  ];
  const allCars = Object.values(CAR_MAP);
  const playerCar = CAR_MAP[playerCarId] ?? allCars[0];
  // Pick AI cars near player car performance tier
  const sortedByPower = [...allCars].sort(
    (a, b) =>
      Math.abs(a.stats.speed + a.stats.handling - (playerCar.stats.speed + playerCar.stats.handling)) -
      Math.abs(b.stats.speed + b.stats.handling - (playerCar.stats.speed + playerCar.stats.handling))
  );

  const setups: RacerSetup[] = [];
  for (let i = 0; i < count; i++) {
    const car = sortedByPower[(i + 1) % sortedByPower.length];
    const cust = getDefaultCustomization(car.id);
    setups.push({
      id: `ai-${i}`,
      name: aiNames[i % aiNames.length],
      carSpec: car,
      customization: cust,
      isLocal: false,
      isAI: true,
      slotIndex: i + 1,
    });
  }
  return setups;
}
