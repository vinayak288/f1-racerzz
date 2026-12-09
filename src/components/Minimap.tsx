import { TrackSplineData } from '@shared/trackMath';

interface MinimapProps {
  spline: TrackSplineData | null;
  racers: {
    id: string;
    name: string;
    x: number;
    z: number;
    isLocal: boolean;
    color: string;
  }[];
}

export function Minimap({ spline, racers }: MinimapProps) {
  if (!spline) return null;

  const { minX, maxX, minZ, maxZ } = spline.bounds;
  const pad = 35;
  const width = Math.max(1, maxX - minX + pad * 2);
  const height = Math.max(1, maxZ - minZ + pad * 2);
  const size = 156;
  const scale = Math.min(size / width, size / height);

  const project = (x: number, z: number) => ({
    px: (x - minX + pad) * scale + (size - width * scale) * 0.5,
    py: (z - minZ + pad) * scale + (size - height * scale) * 0.5,
  });

  const pathD = spline.samples
    .filter((_, idx) => idx % 3 === 0)
    .map((s, idx) => {
      const { px, py } = project(s.point.x, s.point.z);
      return `${idx === 0 ? 'M' : 'L'}${px.toFixed(1)},${py.toFixed(1)}`;
    })
    .join(' ') + ' Z';

  const startPt = project(spline.samples[0].point.x, spline.samples[0].point.z);

  return (
    <div className="hud-panel rounded-xl p-2.5">
      <div className="mb-1 flex items-center justify-between text-[10px] font-bold uppercase tracking-widest text-slate-400">
        <span>CIRCUIT RADAR</span>
        <span className="text-[#00d2ff]">LIVE</span>
      </div>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="block">
        <path
          d={pathD}
          fill="none"
          stroke="rgba(255,255,255,0.22)"
          strokeWidth="6"
          strokeLinejoin="round"
        />
        <path
          d={pathD}
          fill="none"
          stroke="rgba(255,255,255,0.65)"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <circle cx={startPt.px} cy={startPt.py} r="4" fill="#ff2a3c" />
        {racers.map((r) => {
          const { px, py } = project(r.x, r.z);
          return (
            <g key={r.id}>
              {r.isLocal && (
                <circle cx={px} cy={py} r="8" fill="rgba(0,210,255,0.28)" />
              )}
              <circle
                cx={px}
                cy={py}
                r={r.isLocal ? 4.8 : 3.5}
                fill={r.isLocal ? '#00d2ff' : '#f97316'}
                stroke="#06080d"
                strokeWidth="1.2"
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
}
