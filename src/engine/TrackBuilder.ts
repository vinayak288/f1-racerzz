import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { MapConfig } from '@shared/types';
import { TrackSplineData, buildTrackSpline } from '@shared/trackMath';

export interface TrafficCar {
  mesh: THREE.Group;
  body: RAPIER.RigidBody;
  t: number;
  laneOffset: number;
  speed: number;
}

function isClearOfRoad(spline: TrackSplineData, x: number, z: number, minClearance: number): boolean {
  const minSq = minClearance * minClearance;
  for (let i = 0; i < spline.samples.length; i += 2) {
    const p = spline.samples[i].point;
    const dx = x - p.x;
    const dz = z - p.z;
    if (dx * dx + dz * dz < minSq) return false;
  }
  return true;
}

export interface BuiltTrack {
  spline: TrackSplineData;
  groundHandles: Set<number>;
  startLights: THREE.Mesh[];
  oceanMesh?: THREE.Mesh;
  trafficCars: TrafficCar[];
  pitZoneCenter?: THREE.Vector3;
  update: (dt: number, elapsed: number) => void;
  dispose: () => void;
}

function createRoadTexture(map: MapConfig): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = map.theme.roadColor;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle asphalt grain
  for (let i = 0; i < 4500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = map.isNight ? 28 + Math.random() * 20 : 40 + Math.random() * 32;
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Outer edge white lines
  ctx.fillStyle = map.isNight ? '#00d2ff' : '#e2e8f0';
  ctx.fillRect(24, 0, 10, 512);
  ctx.fillRect(478, 0, 10, 512);

  // Center dashed lane divider
  ctx.fillStyle = map.id === 'circuit' ? 'rgba(255,255,255,0.22)' : '#fbbf24';
  for (let y = 16; y < 512; y += 64) {
    ctx.fillRect(252, y, 8, 34);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCurbTexture(primary: string, secondary: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = primary;
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = secondary;
  ctx.fillRect(0, 128, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBuildingTexture(isNight: boolean, accentColor: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = isNight ? '#0a0f1c' : '#1e293b';
  ctx.fillRect(0, 0, 256, 512);

  for (let y = 14; y < 498; y += 22) {
    for (let x = 14; x < 242; x += 26) {
      const lit = Math.random() > (isNight ? 0.38 : 0.65);
      if (lit) {
        ctx.fillStyle = isNight
          ? Math.random() > 0.72
            ? accentColor
            : '#bae6fd'
          : '#93c5fd';
      } else {
        ctx.fillStyle = '#0f172a';
      }
      ctx.fillRect(x, y, 16, 12);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCheckerTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const size = 16;
  for (let y = 0; y < 64; y += size) {
    for (let x = 0; x < 256; x += size) {
      ctx.fillStyle = ((x / size + y / size) % 2 === 0) ? '#ffffff' : '#090d16';
      ctx.fillRect(x, y, size, size);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildTrackWorld(
  scene: THREE.Scene,
  world: RAPIER.World,
  map: MapConfig,
  highQuality: boolean
): BuiltTrack {
  const spline = buildTrackSpline(map.controlPoints, 360);
  const disposables: { dispose: () => void }[] = [];
  const groundHandles = new Set<number>();

  // Sky & Fog setup
  scene.background = new THREE.Color(map.theme.skyBottom);
  scene.fog = new THREE.FogExp2(map.theme.fogColor, map.theme.fogDensity);

  // Lighting
  const hemi = new THREE.HemisphereLight(
    map.theme.ambientColor,
    map.theme.groundColor,
    map.theme.ambientIntensity
  );
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(map.theme.sunColor, map.theme.sunIntensity);
  sun.position.set(...map.theme.sunPos);
  if (highQuality) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 20;
    sun.shadow.camera.far = 1100;
    const d = 420;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
  }
  scene.add(sun);

  // Base Ground Plane
  const groundGeo = new THREE.PlaneGeometry(2600, 2600);
  groundGeo.rotateX(-Math.PI / 2);
  const groundMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(map.theme.groundColor),
    roughness: map.isNight ? 0.45 : 0.92,
    metalness: map.isNight ? 0.2 : 0.04,
  });
  const groundMesh = new THREE.Mesh(groundGeo, groundMat);
  groundMesh.position.set(220, -1.2, 100);
  groundMesh.receiveShadow = true;
  scene.add(groundMesh);
  disposables.push(groundGeo, groundMat);

  const groundBody = world.createRigidBody(
    RAPIER.RigidBodyDesc.fixed().setTranslation(220, -1.7, 100)
  );
  const groundCol = world.createCollider(
    RAPIER.ColliderDesc.cuboid(1300, 0.5, 1300).setFriction(0.95),
    groundBody
  );
  groundHandles.add(groundCol.handle);

  // Build Road Ribbon & Curbs & Guardrail Colliders
  const n = spline.samples.length;
  const halfW = map.roadWidth * 0.5;
  const curbW = 1.4;
  const barrierOffset = halfW + curbW + 1.2;

  const roadPositions: number[] = [];
  const roadUvs: number[] = [];
  const roadIndices: number[] = [];

  const curbPositions: number[] = [];
  const curbUvs: number[] = [];
  const curbIndices: number[] = [];

  for (let i = 0; i <= n; i++) {
    const s = spline.samples[i % n];
    const uDist = (i / n) * (spline.totalLength / 14);

    // Road left & right vertices (slightly elevated by 0.08m above nominal y for clean ground clearance)
    const lx = s.point.x + s.right.x * halfW;
    const ly = s.point.y + 0.08;
    const lz = s.point.z + s.right.z * halfW;
    const rx = s.point.x - s.right.x * halfW;
    const ry = s.point.y + 0.08;
    const rz = s.point.z - s.right.z * halfW;

    roadPositions.push(lx, ly, lz, rx, ry, rz);
    roadUvs.push(0, uDist, 1, uDist);

    // Left curb & right curb strips
    const lOutX = s.point.x + s.right.x * (halfW + curbW);
    const lOutZ = s.point.z + s.right.z * (halfW + curbW);
    const rOutX = s.point.x - s.right.x * (halfW + curbW);
    const rOutZ = s.point.z - s.right.z * (halfW + curbW);

    curbPositions.push(
      lOutX, ly + 0.03, lOutZ,
      lx, ly + 0.01, lz,
      rx, ry + 0.01, rz,
      rOutX, ry + 0.03, rOutZ
    );
    curbUvs.push(0, uDist * 2.5, 1, uDist * 2.5, 0, uDist * 2.5, 1, uDist * 2.5);

    if (i < n) {
      const base = i * 2;
      roadIndices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);

      const cb = i * 4;
      curbIndices.push(
        cb, cb + 1, cb + 4, cb + 1, cb + 5, cb + 4,
        cb + 2, cb + 3, cb + 6, cb + 3, cb + 7, cb + 6
      );
    }
  }

  const roadGeo = new THREE.BufferGeometry();
  roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(roadPositions, 3));
  roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(roadUvs, 2));
  roadGeo.setIndex(roadIndices);
  roadGeo.computeVertexNormals();

  const roadTex = createRoadTexture(map);
  const roadMat = new THREE.MeshStandardMaterial({
    map: roadTex,
    roughness: map.isNight ? 0.22 : 0.78,
    metalness: map.isNight ? 0.35 : 0.08,
    side: THREE.DoubleSide,
  });
  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.receiveShadow = true;
  scene.add(roadMesh);
  disposables.push(roadGeo, roadTex, roadMat);

  // Rapier Road Trimesh Collider (Drivable surface)
  const roadPhysicsBody = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  const roadTrimesh = world.createCollider(
    RAPIER.ColliderDesc.trimesh(new Float32Array(roadPositions), new Uint32Array(roadIndices))
      .setFriction(1.0)
      .setRestitution(0.05),
    roadPhysicsBody
  );
  groundHandles.add(roadTrimesh.handle);

  // Curbs Mesh
  const curbGeo = new THREE.BufferGeometry();
  curbGeo.setAttribute('position', new THREE.Float32BufferAttribute(curbPositions, 3));
  curbGeo.setAttribute('uv', new THREE.Float32BufferAttribute(curbUvs, 2));
  curbGeo.setIndex(curbIndices);
  curbGeo.computeVertexNormals();
  const curbTex = createCurbTexture(map.theme.curbPrimary, map.theme.curbSecondary);
  const curbMat = new THREE.MeshStandardMaterial({
    map: curbTex,
    roughness: 0.7,
    side: THREE.DoubleSide,
  });
  const curbMesh = new THREE.Mesh(curbGeo, curbMat);
  curbMesh.receiveShadow = true;
  scene.add(curbMesh);
  disposables.push(curbGeo, curbTex, curbMat);

  // Guardrail Barriers (Visual Instanced Posts + Rail Segments & Rapier Box Colliders every 3 samples)
  const barrierMat = new THREE.MeshStandardMaterial({
    color: map.isNight ? 0x1e293b : 0xcbd5e1,
    metalness: 0.65,
    roughness: 0.35,
  });
  const barrierAccentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(map.theme.curbPrimary),
    emissive: map.isNight ? new THREE.Color(map.theme.curbPrimary) : new THREE.Color(0x000000),
    emissiveIntensity: map.isNight ? 0.9 : 0,
  });
  disposables.push(barrierMat, barrierAccentMat);

  const railSegmentsCount = Math.floor(n / 3) * 2;
  const railGeo = new THREE.BoxGeometry(0.32, 0.9, 12);
  const railInst = new THREE.InstancedMesh(railGeo, barrierMat, railSegmentsCount);
  railInst.castShadow = true;
  disposables.push(railGeo);

  const dummy = new THREE.Object3D();
  const barrierBody = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  let railIdx = 0;

  for (let i = 0; i < n; i += 3) {
    const s = spline.samples[i];
    const next = spline.samples[(i + 3) % n];

    [-1, 1].forEach((side) => {
      const p1x = s.point.x + s.right.x * barrierOffset * side;
      const p1y = s.point.y + 0.55;
      const p1z = s.point.z + s.right.z * barrierOffset * side;

      const p2x = next.point.x + next.right.x * barrierOffset * side;
      const p2y = next.point.y + 0.55;
      const p2z = next.point.z + next.right.z * barrierOffset * side;

      const mx = (p1x + p2x) * 0.5;
      const my = (p1y + p2y) * 0.5;
      const mz = (p1z + p2z) * 0.5;
      const segLen = Math.hypot(p2x - p1x, p2y - p1y, p2z - p1z);
      const yaw = Math.atan2(p2x - p1x, p2z - p1z);

      dummy.position.set(mx, my, mz);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, Math.max(0.5, segLen / 12 + 0.1));
      dummy.updateMatrix();
      if (railIdx < railSegmentsCount) {
        railInst.setMatrixAt(railIdx++, dummy.matrix);
      }

      const halfY = Math.sin(yaw * 0.5);
      const halfW = Math.cos(yaw * 0.5);
      world.createCollider(
        RAPIER.ColliderDesc.cuboid(0.3, 1.35, segLen * 0.55)
          .setTranslation(mx, my + 0.35, mz)
          .setRotation({ x: 0, y: halfY, z: 0, w: halfW })
          .setFriction(0.12)
          .setRestitution(0.35),
        barrierBody
      );
    });
  }
  railInst.instanceMatrix.needsUpdate = true;
  scene.add(railInst);

  // Start / Finish Checkered Line & Overhead Signal Gantry
  const startSample = spline.samples[0];
  const startYaw = Math.atan2(startSample.tangent.x, startSample.tangent.z);
  const checkerTex = createCheckerTexture();
  const checkerMat = new THREE.MeshBasicMaterial({ map: checkerTex });
  const checkerGeo = new THREE.PlaneGeometry(map.roadWidth, 3.2);
  checkerGeo.rotateX(-Math.PI / 2);
  const checkerMesh = new THREE.Mesh(checkerGeo, checkerMat);
  checkerMesh.position.set(startSample.point.x, startSample.point.y + 0.12, startSample.point.z);
  checkerMesh.rotation.y = startYaw;
  scene.add(checkerMesh);
  disposables.push(checkerTex, checkerMat, checkerGeo);

  // Overhead Gantry
  const gantryGroup = new THREE.Group();
  gantryGroup.position.set(startSample.point.x, startSample.point.y, startSample.point.z);
  gantryGroup.rotation.y = startYaw;
  const pillarGeo = new THREE.BoxGeometry(0.9, 8.5, 0.9);
  const gantryMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.7, roughness: 0.3 });
  const pillarL = new THREE.Mesh(pillarGeo, gantryMat);
  pillarL.position.set(halfW + 1.5, 4.25, 0);
  const pillarR = pillarL.clone();
  pillarR.position.x = -(halfW + 1.5);
  const crossBar = new THREE.Mesh(new THREE.BoxGeometry(map.roadWidth + 4, 1.5, 1.3), gantryMat);
  crossBar.position.set(0, 8.0, 0);
  gantryGroup.add(pillarL, pillarR, crossBar);

  const startLights: THREE.Mesh[] = [];
  const lightGeo = new THREE.SphereGeometry(0.32, 12, 12);
  for (let i = 0; i < 5; i++) {
    const lMat = new THREE.MeshStandardMaterial({
      color: 0x330000,
      emissive: 0xff1a2b,
      emissiveIntensity: 0,
    });
    const lightSphere = new THREE.Mesh(lightGeo, lMat);
    lightSphere.position.set(-2.4 + i * 1.2, 7.6, -0.7);
    gantryGroup.add(lightSphere);
    startLights.push(lightSphere);
    disposables.push(lMat);
  }
  scene.add(gantryGroup);
  disposables.push(pillarGeo, gantryMat, lightGeo);

  // Environment-specific scenery
  let oceanMesh: THREE.Mesh | undefined;
  let pitZoneCenter: THREE.Vector3 | undefined;

  if (map.id === 'city' || map.id === 'night_city') {
    const bTex = createBuildingTexture(map.isNight, map.id === 'night_city' ? '#00d2ff' : '#38bdf8');
    const bMat = new THREE.MeshStandardMaterial({
      map: bTex,
      roughness: 0.35,
      metalness: 0.55,
      emissive: map.isNight ? new THREE.Color(0x0b162c) : new THREE.Color(0x000000),
    });
    const bGeo = new THREE.BoxGeometry(1, 1, 1);
    const buildings = new THREE.InstancedMesh(bGeo, bMat, 110);
    let bIdx = 0;
    for (let i = 0; i < n && bIdx < 110; i += 6) {
      const s = spline.samples[i];
      [-1, 1].forEach((side) => {
        if (bIdx >= 110) return;
        const dist = halfW + 16 + Math.random() * 26;
        const bw = 12 + Math.random() * 14;
        const bd = 12 + Math.random() * 14;
        const bh = 28 + Math.random() * 88;
        const bx = s.point.x + s.right.x * dist * side;
        const bz = s.point.z + s.right.z * dist * side;
        if (!isClearOfRoad(spline, bx, bz, halfW + 12)) return;
        dummy.position.set(bx, bh * 0.5 - 1, bz);
        dummy.rotation.set(0, Math.random() * 0.4, 0);
        dummy.scale.set(bw, bh, bd);
        dummy.updateMatrix();
        buildings.setMatrixAt(bIdx++, dummy.matrix);
      });
    }
    buildings.count = bIdx;
    buildings.instanceMatrix.needsUpdate = true;
    scene.add(buildings);
    disposables.push(bTex, bMat, bGeo);

    // Streetlight poles
    const poleGeo = new THREE.CylinderGeometry(0.12, 0.16, 7.5, 8);
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.8 });
    const bulbGeo = new THREE.BoxGeometry(1.1, 0.25, 0.45);
    const bulbMat = new THREE.MeshBasicMaterial({ color: map.isNight ? 0x00d2ff : 0xfef08a });
    const poles = new THREE.InstancedMesh(poleGeo, poleMat, 60);
    const bulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, 60);
    let pIdx = 0;
    for (let i = 0; i < n && pIdx < 60; i += 6) {
      const s = spline.samples[i];
      const yaw = Math.atan2(s.tangent.x, s.tangent.z);
      dummy.position.set(
        s.point.x + s.right.x * (halfW + 3.0),
        s.point.y + 3.7,
        s.point.z + s.right.z * (halfW + 3.0)
      );
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      poles.setMatrixAt(pIdx, dummy.matrix);

      dummy.position.y += 3.6;
      dummy.position.x -= s.right.x * 0.8;
      dummy.position.z -= s.right.z * 0.8;
      dummy.updateMatrix();
      bulbs.setMatrixAt(pIdx, dummy.matrix);
      pIdx++;
    }
    poles.instanceMatrix.needsUpdate = true;
    bulbs.instanceMatrix.needsUpdate = true;
    scene.add(poles, bulbs);
    disposables.push(poleGeo, poleMat, bulbGeo, bulbMat);
  }

  if (map.id === 'mountain' || map.id === 'coastal' || map.id === 'circuit') {
    const trunkGeo = new THREE.CylinderGeometry(0.25, 0.4, 3.2, 6);
    const crownGeo = new THREE.ConeGeometry(2.3, 6.8, 7);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.9 });
    const crownMat = new THREE.MeshStandardMaterial({
      color: map.id === 'mountain' ? 0x1e4620 : 0x166534,
      roughness: 0.85,
    });
    const treeCount = 140;
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
    const crowns = new THREE.InstancedMesh(crownGeo, crownMat, treeCount);
    let tIdx = 0;
    for (let i = 0; i < n && tIdx < treeCount; i += 3) {
      const s = spline.samples[i];
      const side = (i % 2 === 0 ? 1 : -1) * (map.id === 'coastal' ? -1 : 1);
      const dist = halfW + 12 + Math.random() * 48;
      const scale = 0.85 + Math.random() * 0.8;
      const tx = s.point.x + s.right.x * dist * side;
      const tz = s.point.z + s.right.z * dist * side;
      if (!isClearOfRoad(spline, tx, tz, halfW + 9)) continue;
      const ty = Math.max(-1, s.point.y - 1.5);

      dummy.position.set(tx, ty + 1.5 * scale, tz);
      dummy.rotation.set(0, Math.random() * Math.PI, 0);
      dummy.scale.set(scale, scale, scale);
      dummy.updateMatrix();
      trunks.setMatrixAt(tIdx, dummy.matrix);

      dummy.position.y = ty + 5.2 * scale;
      dummy.updateMatrix();
      crowns.setMatrixAt(tIdx, dummy.matrix);
      tIdx++;
    }
    trunks.count = tIdx;
    crowns.count = tIdx;
    trunks.instanceMatrix.needsUpdate = true;
    crowns.instanceMatrix.needsUpdate = true;
    scene.add(trunks, crowns);
    disposables.push(trunkGeo, crownGeo, trunkMat, crownMat);
  }

  if (map.id === 'mountain') {
    // Distant snow-capped Alpine peaks
    const peakGeo = new THREE.ConeGeometry(48, 95, 6);
    const peakMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.9 });
    const peaks = new THREE.InstancedMesh(peakGeo, peakMat, 18);
    for (let i = 0; i < 18; i++) {
      const angle = (i / 18) * Math.PI * 2;
      const radius = 380 + (i % 3) * 90;
      dummy.position.set(220 + Math.cos(angle) * radius, 38, 40 + Math.sin(angle) * radius);
      dummy.scale.set(1 + (i % 2) * 0.6, 0.9 + (i % 3) * 0.4, 1);
      dummy.updateMatrix();
      peaks.setMatrixAt(i, dummy.matrix);
    }
    peaks.instanceMatrix.needsUpdate = true;
    scene.add(peaks);
    disposables.push(peakGeo, peakMat);
  }

  if (map.id === 'desert') {
    const mesaGeo = new THREE.CylinderGeometry(18, 36, 48, 7);
    const mesaMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.92 });
    const mesas = new THREE.InstancedMesh(mesaGeo, mesaMat, 26);
    for (let i = 0; i < 26; i++) {
      const s = spline.samples[(i * 13) % n];
      const side = i % 2 === 0 ? 1 : -1;
      const dist = halfW + 45 + Math.random() * 85;
      dummy.position.set(
        s.point.x + s.right.x * dist * side,
        18,
        s.point.z + s.right.z * dist * side
      );
      dummy.rotation.set(0, Math.random() * Math.PI, 0);
      dummy.scale.set(0.8 + Math.random() * 1.1, 0.6 + Math.random() * 1.2, 0.8 + Math.random());
      dummy.updateMatrix();
      mesas.setMatrixAt(i, dummy.matrix);
    }
    mesas.instanceMatrix.needsUpdate = true;
    scene.add(mesas);
    disposables.push(mesaGeo, mesaMat);
  }

  if (map.hasPitLane) {
    // Racing Circuit Grandstands + Pit Lane Strip
    const standMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0xff2a3c, roughness: 0.4 });
    const standGeo = new THREE.BoxGeometry(14, 12, 70);
    const stand = new THREE.Mesh(standGeo, standMat);
    stand.position.set(
      startSample.point.x + startSample.right.x * (halfW + 18),
      6,
      startSample.point.z + startSample.right.z * (halfW + 18)
    );
    stand.rotation.y = startYaw;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(16, 1.2, 72), roofMat);
    roof.position.set(stand.position.x, 12.6, stand.position.z);
    roof.rotation.y = startYaw;
    scene.add(stand, roof);
    disposables.push(standGeo, standMat, roofMat);

    // Pit lane repair zone beside main straight
    const pitGeo = new THREE.PlaneGeometry(6.5, 68);
    pitGeo.rotateX(-Math.PI / 2);
    const pitMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 });
    const pitMesh = new THREE.Mesh(pitGeo, pitMat);
    pitZoneCenter = new THREE.Vector3(
      startSample.point.x - startSample.right.x * (halfW + 4.5),
      startSample.point.y + 0.11,
      startSample.point.z - startSample.right.z * (halfW + 4.5)
    );
    pitMesh.position.copy(pitZoneCenter);
    pitMesh.rotation.y = startYaw;
    scene.add(pitMesh);
    disposables.push(pitGeo, pitMat);
  }

  if (map.hasOcean) {
    const oceanGeo = new THREE.PlaneGeometry(2400, 2400, 32, 32);
    oceanGeo.rotateX(-Math.PI / 2);
    const oceanMat = new THREE.MeshPhysicalMaterial({
      color: 0x0284c7,
      roughness: 0.14,
      metalness: 0.25,
      clearcoat: 0.9,
      transparent: true,
      opacity: 0.92,
    });
    oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
    oceanMesh.position.set(220, 0.2, 100);
    scene.add(oceanMesh);
    disposables.push(oceanGeo, oceanMat);
  }

  if (map.hasTunnel) {
    // Concrete Mountain Tunnel from sample 75 to 110
    const tunnelMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.85,
      side: THREE.DoubleSide,
    });
    const stripMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    const archGeo = new THREE.CylinderGeometry(halfW + 2.5, halfW + 2.5, 11, 14, 1, true, 0, Math.PI);
    archGeo.rotateZ(Math.PI / 2);
    archGeo.rotateY(Math.PI / 2);
    disposables.push(tunnelMat, stripMat, archGeo);

    for (let i = 76; i <= 110; i += 3) {
      const s = spline.samples[i % n];
      const yaw = Math.atan2(s.tangent.x, s.tangent.z);
      const arch = new THREE.Mesh(archGeo, tunnelMat);
      arch.position.set(s.point.x, s.point.y, s.point.z);
      arch.rotation.y = yaw;
      scene.add(arch);

      if (i % 6 === 0) {
        const bulb = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.25, 0.6), stripMat);
        bulb.position.set(s.point.x, s.point.y + halfW + 1.8, s.point.z);
        bulb.rotation.y = yaw;
        scene.add(bulb);
      }
    }
  }

  // Ambient moving traffic cars on City / Coastal / Night City maps
  const trafficCars: TrafficCar[] = [];
  if (map.hasTraffic) {
    const trafficColors = [0x94a3b8, 0x3b82f6, 0xeab308, 0xf8fafc, 0x10b981];
    for (let i = 0; i < 6; i++) {
      const t = (0.14 + i * 0.14) % 1;
      const sample = spline.samples[Math.floor(t * n)];
      const laneOffset = i % 2 === 0 ? halfW * 0.42 : -halfW * 0.42;
      const yaw = Math.atan2(sample.tangent.x, sample.tangent.z);

      const tGroup = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(1.9, 1.25, 4.3),
        new THREE.MeshStandardMaterial({
          color: trafficColors[i % trafficColors.length],
          metalness: 0.5,
          roughness: 0.35,
        })
      );
      body.position.y = 0.65;
      body.castShadow = true;
      const cabin = new THREE.Mesh(
        new THREE.BoxGeometry(1.6, 0.65, 2.1),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.2 })
      );
      cabin.position.y = 1.45;
      const tail = new THREE.Mesh(
        new THREE.BoxGeometry(1.5, 0.15, 0.1),
        new THREE.MeshBasicMaterial({ color: 0xff2a3c })
      );
      tail.position.set(0, 0.75, -2.16);
      tGroup.add(body, cabin, tail);

      const px = sample.point.x + sample.right.x * laneOffset;
      const py = sample.point.y + 0.1;
      const pz = sample.point.z + sample.right.z * laneOffset;
      tGroup.position.set(px, py, pz);
      tGroup.rotation.y = yaw;
      scene.add(tGroup);

      const rb = world.createRigidBody(
        RAPIER.RigidBodyDesc.kinematicPositionBased()
          .setTranslation(px, py + 0.7, pz)
          .setRotation({ x: 0, y: Math.sin(yaw * 0.5), z: 0, w: Math.cos(yaw * 0.5) })
      );
      world.createCollider(RAPIER.ColliderDesc.cuboid(0.95, 0.7, 2.15), rb);

      trafficCars.push({
        mesh: tGroup,
        body: rb,
        t,
        laneOffset,
        speed: 14 + (i % 3) * 3.5, // ~50-75 km/h
      });
    }
  }

  const update = (dt: number, elapsed: number) => {
    if (oceanMesh) {
      oceanMesh.position.y = 0.2 + Math.sin(elapsed * 1.4) * 0.25;
    }

    for (const tc of trafficCars) {
      tc.t = (tc.t + (tc.speed * dt) / spline.totalLength) % 1;
      const idx = Math.floor(tc.t * n) % n;
      const s = spline.samples[idx];
      const yaw = Math.atan2(s.tangent.x, s.tangent.z);
      const px = s.point.x + s.right.x * tc.laneOffset;
      const py = s.point.y + 0.1;
      const pz = s.point.z + s.right.z * tc.laneOffset;

      tc.mesh.position.set(px, py, pz);
      tc.mesh.rotation.y = yaw;
      tc.body.setNextKinematicTranslation({ x: px, y: py + 0.7, z: pz });
      tc.body.setNextKinematicRotation({
        x: 0,
        y: Math.sin(yaw * 0.5),
        z: 0,
        w: Math.cos(yaw * 0.5),
      });
    }
  };

  const dispose = () => {
    disposables.forEach((d) => d.dispose());
  };

  return {
    spline,
    groundHandles,
    startLights,
    oceanMesh,
    trafficCars,
    pitZoneCenter,
    update,
    dispose,
  };
}
