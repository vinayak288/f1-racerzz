export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface TrackSample {
  t: number; // 0..1
  point: Vec3;
  tangent: Vec3;
  right: Vec3;
  up: Vec3;
  distance: number;
}

export interface TrackSplineData {
  samples: TrackSample[];
  totalLength: number;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
}

function catmullRom(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

export function evaluateClosedSpline(points: [number, number, number][], t: number): Vec3 {
  const n = points.length;
  const wrappedT = ((t % 1) + 1) % 1;
  const scaled = wrappedT * n;
  const idx = Math.floor(scaled) % n;
  const localT = scaled - Math.floor(scaled);

  const p0 = points[(idx - 1 + n) % n];
  const p1 = points[idx];
  const p2 = points[(idx + 1) % n];
  const p3 = points[(idx + 2) % n];

  return {
    x: catmullRom(p0[0], p1[0], p2[0], p3[0], localT),
    y: catmullRom(p0[1], p1[1], p2[1], p3[1], localT),
    z: catmullRom(p0[2], p1[2], p2[2], p3[2], localT),
  };
}

function normalize(v: Vec3): Vec3 {
  const len = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

export function buildTrackSpline(
  controlPoints: [number, number, number][],
  sampleCount = 360
): TrackSplineData {
  const rawPoints: Vec3[] = [];
  for (let i = 0; i < sampleCount; i++) {
    rawPoints.push(evaluateClosedSpline(controlPoints, i / sampleCount));
  }

  let totalLength = 0;
  const distances: number[] = [0];
  for (let i = 1; i <= sampleCount; i++) {
    const prev = rawPoints[i - 1];
    const curr = rawPoints[i % sampleCount];
    const seg = Math.hypot(curr.x - prev.x, curr.y - prev.y, curr.z - prev.z);
    totalLength += seg;
    if (i < sampleCount) distances.push(totalLength);
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  const samples: TrackSample[] = [];
  const worldUp: Vec3 = { x: 0, y: 1, z: 0 };

  for (let i = 0; i < sampleCount; i++) {
    const prev = rawPoints[(i - 1 + sampleCount) % sampleCount];
    const curr = rawPoints[i];
    const next = rawPoints[(i + 1) % sampleCount];

    const tangent = normalize({
      x: next.x - prev.x,
      y: next.y - prev.y,
      z: next.z - prev.z,
    });
    const right = normalize(cross(tangent, worldUp));
    const up = normalize(cross(right, tangent));

    minX = Math.min(minX, curr.x);
    maxX = Math.max(maxX, curr.x);
    minZ = Math.min(minZ, curr.z);
    maxZ = Math.max(maxZ, curr.z);

    samples.push({
      t: i / sampleCount,
      point: curr,
      tangent,
      right,
      up,
      distance: distances[i],
    });
  }

  return {
    samples,
    totalLength,
    bounds: { minX, maxX, minZ, maxZ },
  };
}

export function findClosestSample(
  spline: TrackSplineData,
  pos: Vec3,
  hintIndex?: number
): { index: number; sample: TrackSample; distSq: number } {
  const n = spline.samples.length;
  let bestIdx = 0;
  let bestDistSq = Infinity;

  if (hintIndex !== undefined && hintIndex >= 0 && hintIndex < n) {
    // Search a local window first (+/- 35 samples)
    for (let offset = -35; offset <= 35; offset++) {
      const idx = (hintIndex + offset + n) % n;
      const p = spline.samples[idx].point;
      const dx = pos.x - p.x;
      const dy = pos.y - p.y;
      const dz = pos.z - p.z;
      const dSq = dx * dx + dy * dy * 0.25 + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestIdx = idx;
      }
    }
    if (bestDistSq < 1800) {
      return { index: bestIdx, sample: spline.samples[bestIdx], distSq: bestDistSq };
    }
  }

  // Full scan fallback
  for (let i = 0; i < n; i++) {
    const p = spline.samples[i].point;
    const dx = pos.x - p.x;
    const dy = pos.y - p.y;
    const dz = pos.z - p.z;
    const dSq = dx * dx + dy * dy * 0.25 + dz * dz;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestIdx = i;
    }
  }

  return { index: bestIdx, sample: spline.samples[bestIdx], distSq: bestDistSq };
}

export function getGridSlotTransform(
  spline: TrackSplineData,
  slotIndex: number,
  roadWidth: number
): { position: Vec3; yaw: number } {
  const n = spline.samples.length;
  // Place grid just behind t=0 start/finish line, alternating left & right rows
  const row = Math.floor(slotIndex / 2);
  const col = slotIndex % 2 === 0 ? -1 : 1;
  const backSamples = Math.round(((10 + row * 11) / spline.totalLength) * n);
  const sampleIdx = (n - backSamples + n) % n;
  const sample = spline.samples[sampleIdx];
  const lateralOffset = col * Math.min(roadWidth * 0.22, 3.2);

  return {
    position: {
      x: sample.point.x + sample.right.x * lateralOffset,
      y: sample.point.y + 0.85,
      z: sample.point.z + sample.right.z * lateralOffset,
    },
    yaw: Math.atan2(sample.tangent.x, sample.tangent.z),
  };
}
