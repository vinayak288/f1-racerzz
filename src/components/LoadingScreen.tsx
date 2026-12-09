export function LoadingScreen({
  title = 'LOADING CIRCUIT...',
  subtitle = 'Initializing Rapier 3D Physics & Telemetry',
}: {
  title?: string;
  subtitle?: string;
}) {
  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#06080d] text-center">
      <div className="relative mb-6 flex h-20 w-20 items-center justify-center">
        <div className="absolute inset-0 animate-spin rounded-full border-2 border-transparent border-t-[#ff2a3c] border-r-[#00d2ff]" />
        <span className="font-display text-xl font-black text-white">F1</span>
      </div>
      <div className="font-display text-xl font-black tracking-widest text-white">{title}</div>
      <div className="mt-2 text-xs uppercase tracking-[0.2em] text-slate-400">{subtitle}</div>
    </div>
  );
}
