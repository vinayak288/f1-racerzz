import * as THREE from 'three';
import { CarCustomization, CarSpec } from '@shared/types';
import { CarMeshRig, buildCarMesh } from './CarMeshBuilder';

export class GaragePreviewEngine {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly turntable: THREE.Group;
  private carRig: CarMeshRig | null = null;
  private animId = 0;
  private autoRotate = true;
  private orbitYaw = 0.65;
  private orbitPitch = 0.22;
  private orbitDist = 6.2;
  private isDragging = false;
  private lastX = 0;
  private lastY = 0;
  private resizeObserver: ResizeObserver;

  constructor(private readonly container: HTMLElement, options: { autoRotate?: boolean } = {}) {
    this.autoRotate = options.autoRotate ?? true;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#070b14');
    this.scene.fog = new THREE.Fog('#070b14', 12, 34);

    const w = Math.max(container.clientWidth, 320);
    const h = Math.max(container.clientHeight, 240);

    this.camera = new THREE.PerspectiveCamera(40, w / h, 0.1, 100);
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.2;

    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);

    // Studio Lighting
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x0f172a, 1.1);
    this.scene.add(hemi);

    const keyLight = new THREE.SpotLight(0xffffff, 80, 35, Math.PI * 0.3, 0.5, 1.2);
    keyLight.position.set(5, 8, 6);
    keyLight.castShadow = true;
    this.scene.add(keyLight);

    const rimRed = new THREE.PointLight(0xff2a3c, 22, 18);
    rimRed.position.set(-5, 3.2, -4);
    this.scene.add(rimRed);

    const rimBlue = new THREE.PointLight(0x00d2ff, 22, 18);
    rimBlue.position.set(5, 2.8, -4);
    this.scene.add(rimBlue);

    // Showroom Floor & Turntable Ring
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(18, 48),
      new THREE.MeshStandardMaterial({ color: 0x0b111e, roughness: 0.25, metalness: 0.6 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(3.2, 3.35, 64),
      new THREE.MeshBasicMaterial({ color: 0x00d2ff, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.01;
    this.scene.add(ring);

    this.turntable = new THREE.Group();
    this.scene.add(this.turntable);

    // Interactive orbit pointer drag
    const el = this.renderer.domElement;
    el.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    el.addEventListener('wheel', this.onWheel, { passive: true });

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.animate();
  }

  public setCar(spec: CarSpec, customization: CarCustomization): void {
    if (this.carRig) {
      this.turntable.remove(this.carRig.root);
      this.carRig.dispose();
    }
    this.carRig = buildCarMesh(spec, customization, { withHeadlights: false });
    this.carRig.root.position.y = spec.physics.bodySize[1] * 0.45 + 0.14;
    this.turntable.add(this.carRig.root);
  }

  private onPointerDown = (e: PointerEvent): void => {
    this.isDragging = true;
    this.lastX = e.clientX;
    this.lastY = e.clientY;
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (!this.isDragging) return;
    const dx = e.clientX - this.lastX;
    const dy = e.clientY - this.lastY;
    this.lastX = e.clientX;
    this.lastY = e.clientY;
    this.orbitYaw -= dx * 0.008;
    this.orbitPitch = Math.max(0.08, Math.min(0.85, this.orbitPitch + dy * 0.006));
  };

  private onPointerUp = (): void => {
    this.isDragging = false;
  };

  private onWheel = (e: WheelEvent): void => {
    this.orbitDist = Math.max(4.2, Math.min(9.5, this.orbitDist + e.deltaY * 0.004));
  };

  private handleResize(): void {
    const w = Math.max(this.container.clientWidth, 240);
    const h = Math.max(this.container.clientHeight, 200);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  private animate = (): void => {
    this.animId = requestAnimationFrame(this.animate);
    if (this.autoRotate && !this.isDragging) {
      this.orbitYaw += 0.0045;
    }

    const cx = Math.sin(this.orbitYaw) * Math.cos(this.orbitPitch) * this.orbitDist;
    const cy = Math.sin(this.orbitPitch) * this.orbitDist + 0.65;
    const cz = Math.cos(this.orbitYaw) * Math.cos(this.orbitPitch) * this.orbitDist;

    this.camera.position.set(cx, cy, cz);
    this.camera.lookAt(0, 0.72, 0);

    this.renderer.render(this.scene, this.camera);
  };

  public dispose(): void {
    cancelAnimationFrame(this.animId);
    this.resizeObserver.disconnect();
    const el = this.renderer.domElement;
    el.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    el.removeEventListener('wheel', this.onWheel);
    this.carRig?.dispose();
    this.renderer.dispose();
  }
}
