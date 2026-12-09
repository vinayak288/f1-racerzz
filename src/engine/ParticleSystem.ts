import * as THREE from 'three';

interface ParticleSlot {
  active: boolean;
  age: number;
  maxAge: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
}

export class ParticleSystem {
  private readonly maxParticles = 450;
  private readonly positions: Float32Array;
  private readonly colors: Float32Array;
  private readonly slots: ParticleSlot[] = [];
  private readonly geometry: THREE.BufferGeometry;
  private readonly points: THREE.Points;
  private cursor = 0;

  constructor(scene: THREE.Scene) {
    this.positions = new Float32Array(this.maxParticles * 3);
    this.colors = new Float32Array(this.maxParticles * 3);

    for (let i = 0; i < this.maxParticles; i++) {
      this.positions[i * 3 + 1] = -9999;
      this.slots.push({
        active: false,
        age: 0,
        maxAge: 1,
        vx: 0,
        vy: 0,
        vz: 0,
        size: 1,
      });
    }

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.geometry.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));

    const tex = this.createRadialSpriteTexture();
    const material = new THREE.PointsMaterial({
      size: 1.5,
      map: tex,
      vertexColors: true,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.points = new THREE.Points(this.geometry, material);
    this.points.frustumCulled = false;
    scene.add(this.points);
  }

  public spawnSmoke(x: number, y: number, z: number, colorHex = 0xdbeafe, count = 2): void {
    const c = new THREE.Color(colorHex);
    for (let i = 0; i < count; i++) {
      this.emit(
        x + (Math.random() - 0.5) * 0.45,
        y + 0.15,
        z + (Math.random() - 0.5) * 0.45,
        (Math.random() - 0.5) * 1.4,
        0.9 + Math.random() * 1.2,
        (Math.random() - 0.5) * 1.4,
        0.55 + Math.random() * 0.35,
        c.r * 0.55,
        c.g * 0.55,
        c.b * 0.55
      );
    }
  }

  public spawnDust(x: number, y: number, z: number): void {
    this.emit(
      x + (Math.random() - 0.5) * 0.7,
      y + 0.2,
      z + (Math.random() - 0.5) * 0.7,
      (Math.random() - 0.5) * 2.2,
      1.2 + Math.random() * 1.5,
      (Math.random() - 0.5) * 2.2,
      0.7,
      0.78,
      0.58,
      0.34
    );
  }

  public spawnSparks(x: number, y: number, z: number, count = 16): void {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const spd = 4 + Math.random() * 10;
      this.emit(
        x,
        y + 0.35,
        z,
        Math.cos(angle) * spd,
        2.5 + Math.random() * 6,
        Math.sin(angle) * spd,
        0.35 + Math.random() * 0.25,
        1.0,
        0.55 + Math.random() * 0.4,
        0.1
      );
    }
  }

  public spawnNitro(x: number, y: number, z: number, dirX: number, dirZ: number): void {
    const cyan = Math.random() > 0.35;
    this.emit(
      x + (Math.random() - 0.5) * 0.25,
      y,
      z + (Math.random() - 0.5) * 0.25,
      dirX * 14 + (Math.random() - 0.5) * 1.2,
      0.2 + Math.random() * 0.6,
      dirZ * 14 + (Math.random() - 0.5) * 1.2,
      0.16 + Math.random() * 0.08,
      cyan ? 0.15 : 1.0,
      cyan ? 0.85 : 0.45,
      cyan ? 1.0 : 0.1
    );
  }

  private emit(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    maxAge: number,
    r: number,
    g: number,
    b: number
  ): void {
    const idx = this.cursor;
    this.cursor = (this.cursor + 1) % this.maxParticles;

    const slot = this.slots[idx];
    slot.active = true;
    slot.age = 0;
    slot.maxAge = maxAge;
    slot.vx = vx;
    slot.vy = vy;
    slot.vz = vz;

    this.positions[idx * 3] = x;
    this.positions[idx * 3 + 1] = y;
    this.positions[idx * 3 + 2] = z;

    this.colors[idx * 3] = r;
    this.colors[idx * 3 + 1] = g;
    this.colors[idx * 3 + 2] = b;
  }

  public update(dt: number): void {
    let dirty = false;
    for (let i = 0; i < this.maxParticles; i++) {
      const slot = this.slots[i];
      if (!slot.active) continue;
      dirty = true;
      slot.age += dt;
      if (slot.age >= slot.maxAge) {
        slot.active = false;
        this.positions[i * 3 + 1] = -9999;
        continue;
      }
      this.positions[i * 3] += slot.vx * dt;
      this.positions[i * 3 + 1] += slot.vy * dt;
      this.positions[i * 3 + 2] += slot.vz * dt;
      slot.vy -= 2.5 * dt;
      const fade = Math.max(0, 1 - slot.age / slot.maxAge);
      this.colors[i * 3] *= 0.96 + fade * 0.03;
      this.colors[i * 3 + 1] *= 0.96 + fade * 0.03;
      this.colors[i * 3 + 2] *= 0.96 + fade * 0.03;
    }

    if (dirty) {
      this.geometry.attributes.position.needsUpdate = true;
      this.geometry.attributes.color.needsUpdate = true;
    }
  }

  private createRadialSpriteTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.45, 'rgba(255,255,255,0.55)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(canvas);
  }

  public dispose(): void {
    this.geometry.dispose();
    (this.points.material as THREE.Material).dispose();
  }
}
