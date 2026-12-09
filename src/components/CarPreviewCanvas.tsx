import { useEffect, useRef } from 'react';
import { CarCustomization, CarSpec } from '@shared/types';
import { GaragePreviewEngine } from '@/engine/GaragePreviewEngine';

interface CarPreviewCanvasProps {
  car: CarSpec;
  customization: CarCustomization;
  autoRotate?: boolean;
  className?: string;
}

export function CarPreviewCanvas({
  car,
  customization,
  autoRotate = true,
  className = '',
}: CarPreviewCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GaragePreviewEngine | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;
    const engine = new GaragePreviewEngine(containerRef.current, { autoRotate });
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [autoRotate]);

  useEffect(() => {
    engineRef.current?.setCar(car, customization);
  }, [car, customization]);

  return (
    <div
      ref={containerRef}
      className={`relative overflow-hidden rounded-xl border border-white/10 bg-[#070b14] cursor-grab active:cursor-grabbing ${className}`}
    />
  );
}
