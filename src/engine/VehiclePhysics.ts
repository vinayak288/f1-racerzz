import RAPIER from '@dimforge/rapier3d-compat';
import { CarSpec } from '@shared/types';
import { TrackSplineData, findClosestSample } from '@shared/trackMath';

export interface VehicleInput {
  throttle: number; // 0..1
  brake: number; // 0..1
  steer: number; // -1..1 (positive = steer left)
  handbrake: boolean;
  nitro: boolean;
}

export class VehiclePhysics {
  public readonly spec: CarSpec;
  public readonly body: RAPIER.RigidBody;
  public readonly collider: RAPIER.Collider;
  public readonly controller: RAPIER.DynamicRayCastVehicleController;

  public nitro = 100;
  public nitroActive = false;
  public rpm = 1000;
  public gear = 1;
  public speedKmh = 0;
  public slipRatio = 0;
  public drifting = false;
  public steerAngle = 0;
  public damage = 0; // 0..100

  private smoothedSteer = 0;
  private shiftCooldown = 0;
  private wheelGroundHandles: Set<number>;

  constructor(
    world: RAPIER.World,
    spec: CarSpec,
    spawnPos: { x: number; y: number; z: number },
    spawnYaw: number,
    groundHandles: Set<number>
  ) {
    this.spec = spec;
    this.wheelGroundHandles = groundHandles;

    const [bw, bh, bl] = spec.physics.bodySize;
    const halfY = Math.sin(spawnYaw * 0.5);
    const halfW = Math.cos(spawnYaw * 0.5);

    const bodyDesc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(spawnPos.x, spawnPos.y, spawnPos.z)
      .setRotation({ x: 0, y: halfY, z: 0, w: halfW })
      .setLinearDamping(0.05)
      .setAngularDamping(1.2)
      .setCcdEnabled(true);

    this.body = world.createRigidBody(bodyDesc);

    const colliderDesc = RAPIER.ColliderDesc.cuboid(bw * 0.45, bh * 0.35, bl * 0.46)
      .setTranslation(0, bh * 0.14, 0)
      .setMass(spec.physics.massKg)
      .setFriction(0.25)
      .setRestitution(0.2)
      .setActiveEvents(
        RAPIER.ActiveEvents.COLLISION_EVENTS | RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS
      )
      .setContactForceEventThreshold(3500);

    this.collider = world.createCollider(colliderDesc, this.body);

    // Rapier DynamicRayCastVehicleController: +Y up, +Z forward
    this.controller = world.createVehicleController(this.body);
    this.controller.indexUpAxis = 1;
    this.controller.setIndexForwardAxis = 2;

    const halfTrack = spec.physics.trackWidth * 0.5;
    const halfBase = spec.physics.wheelBase * 0.5;
    const restLen = spec.physics.suspensionRestLen;
    const radius = spec.physics.wheelRadius;
    const hardPointY = -bh * 0.08 + restLen * 0.4;

    const wheelCoords: [number, number, number][] = [
      [halfTrack, hardPointY, halfBase], // FL
      [-halfTrack, hardPointY, halfBase], // FR
      [halfTrack, hardPointY, -halfBase], // RL
      [-halfTrack, hardPointY, -halfBase], // RR
    ];

    const suspensionDir = { x: 0, y: -1, z: 0 };
    const axleDir = { x: -1, y: 0, z: 0 };

    wheelCoords.forEach(([wx, wy, wz], idx) => {
      this.controller.addWheel(
        { x: wx, y: wy, z: wz },
        suspensionDir,
        axleDir,
        restLen,
        radius
      );

      const isFront = idx < 2;
      this.controller.setWheelSuspensionStiffness(idx, spec.physics.suspensionStiffness * 0.0011);
      this.controller.setWheelSuspensionCompression(idx, spec.physics.suspensionDamping * 0.0009);
      this.controller.setWheelSuspensionRelaxation(idx, spec.physics.suspensionDamping * 0.0011);
      this.controller.setWheelMaxSuspensionTravel(idx, restLen * 0.72);
      this.controller.setWheelMaxSuspensionForce(idx, spec.physics.massKg * 28);
      this.controller.setWheelFrictionSlip(
        idx,
        isFront ? spec.physics.gripFront * 2.4 : spec.physics.gripRear * 2.4
      );
      this.controller.setWheelSideFrictionStiffness(
        idx,
        isFront ? spec.physics.gripFront * 1.5 : spec.physics.gripRear * 1.45
      );
    });
  }

  public holdAtStart(throttlePreview: number): void {
    // Keep car settled smoothly on suspension during 3-2-1 countdown without moving or reversing
    const p = this.spec.physics;
    for (let i = 0; i < 4; i++) {
      this.controller.setWheelEngineForce(i, 0);
      this.controller.setWheelBrake(i, p.brakeForce * 0.05);
      this.controller.setWheelSteering(i, 0);
    }
    this.controller.updateVehicle(1 / 60, undefined, undefined, (col) =>
      this.wheelGroundHandles.has(col.handle)
    );
    const vel = this.body.linvel();
    this.body.setLinvel({ x: 0, y: Math.min(0, vel.y), z: 0 }, true);
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.speedKmh = 0;
    this.gear = 1;
    const revTarget = p.idleRpm + throttlePreview * (p.redlineRpm * 0.65);
    this.rpm += (revTarget - this.rpm) * 0.18;
  }

  public step(
    dt: number,
    input: VehicleInput,
    surfaceGrip: number,
    damageEnabled: boolean
  ): void {
    const p = this.spec.physics;
    const forwardMs = this.controller.currentVehicleSpeed();
    const speedAbsMs = Math.abs(forwardMs);
    this.speedKmh = speedAbsMs * 3.6;

    const damageFactor = damageEnabled ? Math.max(0.68, 1 - (this.damage / 100) * 0.32) : 1;

    // Speed-dependent steering (keeps high-speed turns stable while cornering crisply at lower speeds)
    const speedFactor = 1 / (1 + speedAbsMs * p.speedSteerFactor * 2.4);
    const targetSteer = input.steer * p.maxSteerRad * speedFactor;
    const steerRate = Math.abs(targetSteer) < Math.abs(this.smoothedSteer) ? 12 : 7.5;
    this.smoothedSteer += (targetSteer - this.smoothedSteer) * Math.min(1, dt * steerRate);
    this.steerAngle = this.smoothedSteer;

    this.controller.setWheelSteering(0, this.smoothedSteer);
    this.controller.setWheelSteering(1, this.smoothedSteer);

    // Nitro boost logic
    const wantsNitro = input.nitro && this.nitro > 1 && input.throttle > 0.1;
    this.nitroActive = wantsNitro;
    if (wantsNitro) {
      this.nitro = Math.max(0, this.nitro - dt * 24);
    } else {
      this.nitro = Math.min(100, this.nitro + dt * (this.drifting ? 14 : 5));
    }

    const effectiveMaxMs = (p.maxSpeedKmh / 3.6) * damageFactor * (this.nitroActive ? 1.18 : 1.0);
    const engineScale = (this.nitroActive ? 1.55 : 1.0) * damageFactor;

    let accelForce = 0;
    let brakeVal = 0;

    if (input.throttle > 0.02) {
      if (forwardMs < -1.2) {
        brakeVal = p.brakeForce * 0.14 * input.throttle;
      } else if (forwardMs < effectiveMaxMs) {
        const taper = Math.max(0.28, 1 - Math.pow(Math.max(0, forwardMs) / effectiveMaxMs, 2.4));
        accelForce = p.engineForce * input.throttle * engineScale * taper * 1.55;
      }
    }

    if (input.brake > 0.02) {
      if (forwardMs > 1.2) {
        brakeVal = p.brakeForce * 0.16 * input.brake;
        // High-speed carbon-ceramic braking assist
        const velNow = this.body.linvel();
        const spdNow = Math.hypot(velNow.x, velNow.z);
        if (spdNow > 2) {
          this.body.addForce(
            {
              x: -(velNow.x / spdNow) * p.massKg * 14 * input.brake,
              y: 0,
              z: -(velNow.z / spdNow) * p.massKg * 14 * input.brake,
            },
            true
          );
        }
      } else if (input.throttle < 0.05 && !input.handbrake) {
        const maxRevMs = 18;
        if (forwardMs > -maxRevMs) {
          accelForce = -p.engineForce * 0.75 * input.brake;
        }
      }
    }

    const frontShare = p.awdBias;
    const rearShare = 1 - frontShare;
    this.controller.setWheelEngineForce(0, (accelForce * frontShare) * 0.5);
    this.controller.setWheelEngineForce(1, (accelForce * frontShare) * 0.5);
    this.controller.setWheelEngineForce(2, (accelForce * rearShare) * 0.5);
    this.controller.setWheelEngineForce(3, (accelForce * rearShare) * 0.5);

    const hbBrake = input.handbrake ? p.brakeForce * 0.12 : 0;
    this.controller.setWheelBrake(0, brakeVal * 0.65);
    this.controller.setWheelBrake(1, brakeVal * 0.65);
    this.controller.setWheelBrake(2, Math.max(brakeVal * 0.35, hbBrake));
    this.controller.setWheelBrake(3, Math.max(brakeVal * 0.35, hbBrake));

    const rearSlipTarget = input.handbrake
      ? p.gripRear * p.driftSlipFactor * 0.45 * surfaceGrip
      : p.gripRear *
        surfaceGrip *
        (1.45 - Math.min(0.4, Math.abs(this.smoothedSteer) * (speedAbsMs / 48) * (1 - p.driftSlipFactor)));

    this.controller.setWheelSideFrictionStiffness(0, p.gripFront * 1.55 * surfaceGrip);
    this.controller.setWheelSideFrictionStiffness(1, p.gripFront * 1.55 * surfaceGrip);
    this.controller.setWheelSideFrictionStiffness(2, Math.max(0.35, rearSlipTarget));
    this.controller.setWheelSideFrictionStiffness(3, Math.max(0.35, rearSlipTarget));

    this.controller.updateVehicle(dt, undefined, undefined, (col) =>
      this.wheelGroundHandles.has(col.handle)
    );

    const vel = this.body.linvel();
    const horizSpeedSq = vel.x * vel.x + vel.z * vel.z;
    const horizSpeed = Math.sqrt(horizSpeedSq);

    if (horizSpeed > effectiveMaxMs) {
      const clampRatio = effectiveMaxMs / horizSpeed;
      this.body.setLinvel(
        { x: vel.x * clampRatio, y: vel.y, z: vel.z * clampRatio },
        true
      );
    }

    const groundedWheels =
      (this.controller.wheelIsInContact(0) ? 1 : 0) +
      (this.controller.wheelIsInContact(1) ? 1 : 0) +
      (this.controller.wheelIsInContact(2) ? 1 : 0) +
      (this.controller.wheelIsInContact(3) ? 1 : 0);

    if (groundedWheels >= 2) {
      const downforce = -p.downforceCoeff * horizSpeedSq * 0.42;
      this.body.addForce({ x: 0, y: downforce, z: 0 }, true);
    }

    if (horizSpeed > 1) {
      const drag = -p.dragCoeff * horizSpeedSq * 0.3;
      this.body.addForce(
        { x: (vel.x / horizSpeed) * drag, y: 0, z: (vel.z / horizSpeed) * drag },
        true
      );
    }

    if (this.nitroActive && forwardMs < effectiveMaxMs * 0.98) {
      const rot = this.body.rotation();
      const fwdX = 2 * (rot.x * rot.z + rot.w * rot.y);
      const fwdZ = 1 - 2 * (rot.x * rot.x + rot.y * rot.y);
      this.body.addForce(
        { x: fwdX * p.massKg * 8.5, y: 0, z: fwdZ * p.massKg * 8.5 },
        true
      );
    }

    const ang = this.body.angvel();
    const rot = this.body.rotation();
    const upY = 1 - 2 * (rot.x * rot.x + rot.z * rot.z);
    if (upY < 0.5) {
      this.body.setAngvel({ x: ang.x * 0.75, y: ang.y * 0.9, z: ang.z * 0.75 }, true);
    }

    const sideImp2 = Math.abs(this.controller.wheelSideImpulse(2) ?? 0);
    const sideImp3 = Math.abs(this.controller.wheelSideImpulse(3) ?? 0);
    const avgSide = (sideImp2 + sideImp3) * 0.5;
    const rawSlip = speedAbsMs > 8 ? Math.min(1, avgSide / (p.massKg * 0.085)) : 0;
    this.slipRatio = input.handbrake && speedAbsMs > 7 ? Math.max(0.65, rawSlip) : rawSlip;
    this.drifting = this.slipRatio > 0.38 && groundedWheels >= 2;

    this.updateTransmission(dt, forwardMs, input.throttle);
  }

  private updateTransmission(dt: number, forwardMs: number, throttle: number): void {
    const p = this.spec.physics;
    this.shiftCooldown = Math.max(0, this.shiftCooldown - dt);

    if (forwardMs < -2.0) {
      this.gear = -1;
      const revRpm = p.idleRpm + (Math.abs(forwardMs) / 18) * (p.redlineRpm * 0.6);
      this.rpm = Math.min(p.redlineRpm, revRpm);
      return;
    }

    if (this.gear <= 0) this.gear = 1;
    const maxMs = p.maxSpeedKmh / 3.6;
    const numGears = p.gearRatios.length;
    const fwdPos = Math.max(0, forwardMs);

    const gearTopMs = maxMs * Math.pow(this.gear / numGears, 1.15);
    const gearMinMs = this.gear === 1 ? 0 : maxMs * Math.pow((this.gear - 1) / numGears, 1.15) * 0.62;
    const gearSpan = Math.max(4, gearTopMs - gearMinMs);
    const inGearRatio = Math.max(0, Math.min(1.08, (fwdPos - gearMinMs) / gearSpan));
    const targetRpm =
      p.idleRpm +
      inGearRatio * (p.redlineRpm - p.idleRpm) * 0.94 +
      throttle * (this.speedKmh < 15 ? 1100 : 280);

    if (this.shiftCooldown <= 0) {
      if (targetRpm > p.redlineRpm * 0.92 && this.gear < numGears) {
        this.gear++;
        this.shiftCooldown = 0.22;
      } else if (fwdPos < gearMinMs * 0.85 && this.gear > 1) {
        this.gear--;
        this.shiftCooldown = 0.22;
      }
    }

    const clampedRpm = Math.max(p.idleRpm, Math.min(p.redlineRpm, targetRpm));
    this.rpm += (clampedRpm - this.rpm) * Math.min(1, dt * 18);
  }

  public resetToTrack(spline: TrackSplineData, hintIdx?: number): number {
    const pos = this.body.translation();
    const { index, sample } = findClosestSample(spline, pos, hintIdx);
    const yaw = Math.atan2(sample.tangent.x, sample.tangent.z);
    this.body.setTranslation(
      { x: sample.point.x, y: sample.point.y + 0.9, z: sample.point.z },
      true
    );
    this.body.setRotation(
      { x: 0, y: Math.sin(yaw * 0.5), z: 0, w: Math.cos(yaw * 0.5) },
      true
    );
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.speedKmh = 0;
    this.gear = 1;
    this.rpm = this.spec.physics.idleRpm;
    this.damage = 0;
    return index;
  }

  public applyCollisionDamage(impulseStrength: number): void {
    const pct = Math.min(16, Math.max(1.2, impulseStrength * 1.8));
    this.damage = Math.min(100, this.damage + pct);
  }
}
