import * as THREE from 'three';
import {
  BodyKitType,
  CarCustomization,
  CarSpec,
  MetallicFinish,
  SpoilerType,
  WheelDesign,
  WindowTintType,
} from '@shared/types';

export interface CarMeshRig {
  root: THREE.Group;
  chassisGroup: THREE.Group;
  wheels: {
    steerPivot: THREE.Group;
    spinGroup: THREE.Group;
    restPos: THREE.Vector3;
  }[];
  tailLightsMat: THREE.MeshStandardMaterial;
  headLightSpotL?: THREE.SpotLight;
  headLightSpotR?: THREE.SpotLight;
  nitroFlames: THREE.Mesh[];
  dispose: () => void;
}

function getFinishMaterialProps(finish: MetallicFinish): {
  metalness: number;
  roughness: number;
  clearcoat: number;
  clearcoatRoughness: number;
} {
  switch (finish) {
    case 'matte':
      return { metalness: 0.15, roughness: 0.82, clearcoat: 0.05, clearcoatRoughness: 0.7 };
    case 'satin':
      return { metalness: 0.45, roughness: 0.45, clearcoat: 0.35, clearcoatRoughness: 0.35 };
    case 'gloss':
      return { metalness: 0.2, roughness: 0.15, clearcoat: 1.0, clearcoatRoughness: 0.08 };
    case 'chrome':
      return { metalness: 0.96, roughness: 0.08, clearcoat: 1.0, clearcoatRoughness: 0.04 };
    case 'metallic':
    default:
      return { metalness: 0.72, roughness: 0.22, clearcoat: 0.9, clearcoatRoughness: 0.1 };
  }
}

function getWindowTintProps(tint: WindowTintType): { color: number; opacity: number } {
  switch (tint) {
    case 'clear':
      return { color: 0x93c5fd, opacity: 0.42 };
    case 'limo':
      return { color: 0x05070c, opacity: 0.94 };
    case 'blue_mirror':
      return { color: 0x0284c7, opacity: 0.85 };
    case 'smoke':
    default:
      return { color: 0x0f172a, opacity: 0.8 };
  }
}

function createLicensePlateTexture(text: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(4, 4, 28, 56);
  ctx.fillStyle = '#ff2a3c';
  ctx.fillRect(4, 4, 28, 12);
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 252, 60);
  ctx.fillStyle = '#090d16';
  ctx.font = 'bold 34px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText((text || 'APEX-01').toUpperCase().slice(0, 8), 142, 34);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildSculptedBodyGeometry(spec: CarSpec): THREE.BufferGeometry {
  const [w, h, l] = spec.physics.bodySize;
  const halfL = l * 0.5;
  const shape = new THREE.Shape();

  if (spec.silhouette === 'formula') {
    // Low needle nose -> cockpit hump -> slim engine cover
    shape.moveTo(-halfL, 0.08);
    shape.lineTo(-halfL * 0.96, h * 0.28);
    shape.lineTo(-halfL * 0.45, h * 0.46);
    shape.lineTo(-halfL * 0.15, h * 0.46);
    shape.lineTo(0.05, h * 0.78);
    shape.lineTo(halfL * 0.35, h * 0.82);
    shape.lineTo(halfL * 0.72, h * 0.5);
    shape.lineTo(halfL, h * 0.35);
    shape.lineTo(halfL, 0.08);
    shape.closePath();
  } else if (spec.silhouette === 'wedge_hyper') {
    shape.moveTo(-halfL, 0.12);
    shape.lineTo(-halfL * 0.97, h * 0.4);
    shape.lineTo(-halfL * 0.38, h * 0.62);
    shape.lineTo(-halfL * 0.08, h * 0.96);
    shape.lineTo(halfL * 0.36, h * 0.92);
    shape.lineTo(halfL * 0.92, h * 0.65);
    shape.lineTo(halfL, h * 0.42);
    shape.lineTo(halfL, 0.14);
    shape.closePath();
  } else if (spec.silhouette === 'gt_front' || spec.silhouette === 'muscle') {
    shape.moveTo(-halfL, 0.14);
    shape.lineTo(-halfL * 0.96, h * 0.52);
    shape.lineTo(-halfL * 0.12, h * 0.64);
    shape.lineTo(halfL * 0.1, h * 0.98);
    shape.lineTo(halfL * 0.48, h * 0.96);
    shape.lineTo(halfL * 0.92, h * 0.66);
    shape.lineTo(halfL, h * 0.48);
    shape.lineTo(halfL, 0.16);
    shape.closePath();
  } else {
    // mid_exotic, jdm_coupe, aero_track
    shape.moveTo(-halfL, 0.12);
    shape.lineTo(-halfL * 0.96, h * 0.44);
    shape.lineTo(-halfL * 0.3, h * 0.6);
    shape.lineTo(-halfL * 0.02, h * 0.96);
    shape.lineTo(halfL * 0.42, h * 0.95);
    shape.lineTo(halfL * 0.88, h * 0.62);
    shape.lineTo(halfL, h * 0.45);
    shape.lineTo(halfL, 0.14);
    shape.closePath();
  }

  const width = spec.silhouette === 'formula' ? w * 0.42 : w * 0.88;
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: true,
    bevelThickness: 0.09,
    bevelSize: 0.07,
    bevelSegments: 3,
  });

  // Extrude builds in XY along +Z; rotate so profile X maps to +Z forward (Wait: nose is -halfL? Let's align!)
  // Right now nose was -halfL and tail was +halfL. Rotate Y = -PI/2 maps +X -> +Z, -X -> -Z!
  // Let's flip so -halfL becomes +Z (front nose) -> rotateY(+PI/2) maps -X -> +Z!
  geo.center();
  geo.rotateY(Math.PI / 2);
  // Check: after rotateY(+PI/2), original +X -> -Z (tail), original -X -> +Z (nose)!
  // So nose is at +Z! That matches VehiclePhysics indexForwardAxis = 2 (+Z)!
  return geo;
}

function createWheelMesh(
  radius: number,
  width: number,
  design: WheelDesign,
  rimColorHex: string,
  accentHex: string
): THREE.Group {
  const group = new THREE.Group();

  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x111419,
    roughness: 0.82,
    metalness: 0.08,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(rimColorHex),
    metalness: 0.86,
    roughness: 0.22,
  });
  const caliperMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(accentHex),
    metalness: 0.5,
    roughness: 0.35,
  });

  // Tire cylinder (aligned along X axle)
  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 24);
  tireGeo.rotateZ(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, tireMat);
  tire.castShadow = true;
  group.add(tire);

  // Inner rim barrel
  const rimGeo = new THREE.CylinderGeometry(radius * 0.68, radius * 0.68, width * 0.86, 20);
  rimGeo.rotateZ(Math.PI / 2);
  const rim = new THREE.Mesh(rimGeo, rimMat);
  group.add(rim);

  // Brake disc + caliper
  const discGeo = new THREE.CylinderGeometry(radius * 0.54, radius * 0.54, width * 0.25, 16);
  discGeo.rotateZ(Math.PI / 2);
  const disc = new THREE.Mesh(
    discGeo,
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.9, roughness: 0.28 })
  );
  group.add(disc);

  const caliper = new THREE.Mesh(new THREE.BoxGeometry(width * 0.35, radius * 0.34, radius * 0.22), caliperMat);
  caliper.position.set(0, radius * 0.25, radius * 0.25);
  group.add(caliper);

  // Spokes by design
  const spokeCount =
    design === 'spoke5' ? 5 : design === 'forged' ? 10 : design === 'turbofan' ? 12 : 6;
  const spokeWidth = design === 'aero' ? radius * 0.22 : radius * 0.08;

  for (let i = 0; i < spokeCount; i++) {
    const angle = (i / spokeCount) * Math.PI * 2;
    const spoke = new THREE.Mesh(
      new THREE.BoxGeometry(width * 0.92, radius * 0.62, spokeWidth),
      rimMat
    );
    spoke.rotation.x = angle;
    spoke.position.set(
      0,
      Math.cos(angle) * radius * 0.32,
      Math.sin(angle) * radius * 0.32
    );
    group.add(spoke);
  }

  return group;
}

function buildSpoiler(
  spoilerId: SpoilerType,
  w: number,
  h: number,
  l: number,
  paintMat: THREE.Material,
  carbonMat: THREE.Material
): THREE.Group | null {
  if (spoilerId === 'none') return null;
  const group = new THREE.Group();

  if (spoilerId === 'ducktail') {
    const lip = new THREE.Mesh(new THREE.BoxGeometry(w * 0.84, 0.14, 0.22), paintMat);
    lip.position.set(0, h * 0.44, -l * 0.47);
    lip.rotation.x = 0.35;
    group.add(lip);
    return group;
  }

  const wingWidth = spoilerId === 'drs_wing' ? w * 0.98 : w * 0.9;
  const wingY = spoilerId === 'drs_wing' ? h * 0.72 : h * 0.6;
  const wingZ = -l * 0.46;

  const blade = new THREE.Mesh(new THREE.BoxGeometry(wingWidth, 0.055, 0.3), carbonMat);
  blade.position.set(0, wingY, wingZ);
  blade.rotation.x = 0.12;
  blade.castShadow = true;
  group.add(blade);

  const endPlateL = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.22, 0.36), paintMat);
  endPlateL.position.set(wingWidth * 0.5, wingY - 0.02, wingZ);
  const endPlateR = endPlateL.clone();
  endPlateR.position.x = -wingWidth * 0.5;
  group.add(endPlateL, endPlateR);

  const strutL = new THREE.Mesh(new THREE.BoxGeometry(0.05, wingY - h * 0.32, 0.14), carbonMat);
  strutL.position.set(wingWidth * 0.22, (wingY + h * 0.32) * 0.5, wingZ + 0.04);
  const strutR = strutL.clone();
  strutR.position.x = -wingWidth * 0.22;
  group.add(strutL, strutR);

  return group;
}

function buildBodyKit(
  kit: BodyKitType,
  w: number,
  h: number,
  l: number,
  paintMat: THREE.Material,
  carbonMat: THREE.Material
): THREE.Group {
  const group = new THREE.Group();
  if (kit === 'stock') return group;

  const splitterDepth = kit === 'track_carbon' ? 0.36 : 0.24;
  const splitter = new THREE.Mesh(
    new THREE.BoxGeometry(w * (kit === 'widebody' ? 1.04 : 0.94), 0.05, splitterDepth),
    carbonMat
  );
  splitter.position.set(0, -h * 0.34, l * 0.48);
  group.add(splitter);

  const skirtL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, l * 0.58), carbonMat);
  skirtL.position.set(w * 0.46, -h * 0.34, 0);
  const skirtR = skirtL.clone();
  skirtR.position.x = -w * 0.46;
  group.add(skirtL, skirtR);

  if (kit === 'widebody' || kit === 'track_carbon') {
    const flareMat = kit === 'track_carbon' ? carbonMat : paintMat;
    const archOffsets: [number, number][] = [
      [w * 0.48, l * 0.31],
      [-w * 0.48, l * 0.31],
      [w * 0.49, -l * 0.31],
      [-w * 0.49, -l * 0.31],
    ];
    archOffsets.forEach(([ax, az]) => {
      const flare = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.24, 0.85), flareMat);
      flare.position.set(ax, -h * 0.14, az);
      group.add(flare);
    });
  }

  return group;
}

export function buildCarMesh(
  spec: CarSpec,
  customization: CarCustomization,
  options: { withHeadlights?: boolean } = {}
): CarMeshRig {
  const root = new THREE.Group();
  const chassisGroup = new THREE.Group();
  root.add(chassisGroup);

  const [w, h, l] = spec.physics.bodySize;
  const finishProps = getFinishMaterialProps(customization.metallicFinish);
  const tintProps = getWindowTintProps(customization.windowTint);

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(customization.paintColor || spec.defaultColor),
    metalness: finishProps.metalness,
    roughness: finishProps.roughness,
    clearcoat: finishProps.clearcoat,
    clearcoatRoughness: finishProps.clearcoatRoughness,
  });

  const carbonMat = new THREE.MeshStandardMaterial({
    color: 0x151922,
    metalness: 0.45,
    roughness: 0.38,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: tintProps.color,
    metalness: 0.25,
    roughness: 0.08,
    transparent: true,
    opacity: tintProps.opacity,
    clearcoat: 1.0,
  });

  const accentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(spec.accentColor),
    metalness: 0.6,
    roughness: 0.25,
  });

  // Main sculpted chassis
  const bodyGeo = buildSculptedBodyGeometry(spec);
  const bodyMesh = new THREE.Mesh(bodyGeo, paintMat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  bodyMesh.position.y = h * 0.08;
  chassisGroup.add(bodyMesh);

  // Formula sidepods + front wing + halo vs closed cockpit canopy
  if (spec.silhouette === 'formula') {
    const podGeo = new THREE.BoxGeometry(w * 0.72, h * 0.34, l * 0.42);
    const pods = new THREE.Mesh(podGeo, paintMat);
    pods.position.set(0, -h * 0.14, -l * 0.04);
    pods.castShadow = true;
    chassisGroup.add(pods);

    const frontWing = new THREE.Mesh(new THREE.BoxGeometry(w * 1.02, 0.06, 0.48), carbonMat);
    frontWing.position.set(0, -h * 0.3, l * 0.49);
    frontWing.castShadow = true;
    chassisGroup.add(frontWing);

    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.28, 0.032, 8, 16, Math.PI),
      carbonMat
    );
    halo.rotation.x = Math.PI * 0.5;
    halo.position.set(0, h * 0.38, l * 0.04);
    chassisGroup.add(halo);
  } else {
    // Sleek tinted cabin glass canopy
    const canopyGeo = new THREE.BoxGeometry(w * 0.74, h * 0.32, l * 0.42);
    const canopy = new THREE.Mesh(canopyGeo, glassMat);
    canopy.position.set(0, h * 0.31, spec.silhouette === 'gt_front' ? -l * 0.06 : l * 0.02);
    chassisGroup.add(canopy);

    // Side intakes / racing stripes
    const intakeL = new THREE.Mesh(new THREE.BoxGeometry(0.08, h * 0.26, l * 0.24), carbonMat);
    intakeL.position.set(w * 0.45, h * 0.02, -l * 0.08);
    const intakeR = intakeL.clone();
    intakeR.position.x = -w * 0.45;
    chassisGroup.add(intakeL, intakeR);
  }

  // Body kit & Spoiler
  const kitGroup = buildBodyKit(customization.bodyKitId, w, h, l, paintMat, carbonMat);
  chassisGroup.add(kitGroup);

  const spoiler = buildSpoiler(customization.spoilerId, w, h, l, paintMat, carbonMat);
  if (spoiler) chassisGroup.add(spoiler);

  // Rear diffuser + twin/quad exhaust pipes
  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(w * 0.78, 0.16, 0.2), carbonMat);
  diffuser.position.set(0, -h * 0.28, -l * 0.49);
  chassisGroup.add(diffuser);

  const exhaustMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    metalness: 0.9,
    roughness: 0.2,
  });
  const nitroFlames: THREE.Mesh[] = [];
  const flameGeo = new THREE.ConeGeometry(0.11, 0.65, 10);
  flameGeo.rotateX(-Math.PI / 2);
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0x00d2ff,
    transparent: true,
    opacity: 0.85,
  });

  [-0.24, 0.24].forEach((ex) => {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.2, 12), exhaustMat);
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set(ex, -h * 0.24, -l * 0.51);
    chassisGroup.add(pipe);

    const flame = new THREE.Mesh(flameGeo, flameMat);
    flame.position.set(ex, -h * 0.24, -l * 0.58 - 0.28);
    flame.visible = false;
    chassisGroup.add(flame);
    nitroFlames.push(flame);
  });

  // License plate
  const plateTex = createLicensePlateTexture(customization.plateText);
  const plateMat = new THREE.MeshBasicMaterial({ map: plateTex });
  const plateMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.14), plateMat);
  plateMesh.rotation.y = Math.PI;
  plateMesh.position.set(0, -h * 0.1, -l * 0.515);
  chassisGroup.add(plateMesh);

  // Headlights & glowing LED taillights
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xe0f2fe,
    emissiveIntensity: options.withHeadlights ? 2.8 : 1.3,
  });
  const tailLightsMat = new THREE.MeshStandardMaterial({
    color: 0xff1a2b,
    emissive: 0xff1a2b,
    emissiveIntensity: 1.4,
  });

  const headL = new THREE.Mesh(new THREE.BoxGeometry(w * 0.22, 0.07, 0.08), headMat);
  headL.position.set(w * 0.3, -h * 0.06, l * 0.49);
  const headR = headL.clone();
  headR.position.x = -w * 0.3;
  chassisGroup.add(headL, headR);

  const tailBar = new THREE.Mesh(new THREE.BoxGeometry(w * 0.78, 0.065, 0.07), tailLightsMat);
  tailBar.position.set(0, h * 0.02, -l * 0.505);
  chassisGroup.add(tailBar);

  // Optional headlights SpotLights for Night City
  let headLightSpotL: THREE.SpotLight | undefined;
  let headLightSpotR: THREE.SpotLight | undefined;
  if (options.withHeadlights) {
    headLightSpotL = new THREE.SpotLight(0xe0f2fe, 48, 85, Math.PI * 0.24, 0.55, 1.4);
    headLightSpotL.position.set(w * 0.3, 0.15, l * 0.5);
    const targetL = new THREE.Object3D();
    targetL.position.set(w * 0.2, -0.6, l * 0.5 + 24);
    chassisGroup.add(headLightSpotL, targetL);
    headLightSpotL.target = targetL;

    headLightSpotR = new THREE.SpotLight(0xe0f2fe, 48, 85, Math.PI * 0.24, 0.55, 1.4);
    headLightSpotR.position.set(-w * 0.3, 0.15, l * 0.5);
    const targetR = new THREE.Object3D();
    targetR.position.set(-w * 0.2, -0.6, l * 0.5 + 24);
    chassisGroup.add(headLightSpotR, targetR);
    headLightSpotR.target = targetR;
  }

  // Neon underglow strip
  if (customization.neonColor && customization.neonColor !== 'none') {
    const neonMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(customization.neonColor),
      transparent: true,
      opacity: 0.62,
      side: THREE.DoubleSide,
    });
    const underPlane = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.95, l * 0.88), neonMat);
    underPlane.rotation.x = -Math.PI / 2;
    underPlane.position.y = -h * 0.37;
    chassisGroup.add(underPlane);

    const neonLight = new THREE.PointLight(new THREE.Color(customization.neonColor), 4.5, 9);
    neonLight.position.set(0, -h * 0.35, 0);
    chassisGroup.add(neonLight);
  }

  // Accent livery stripe along lower hood & rear deck (avoids protruding across glass canopy)
  const hoodStripe = new THREE.Mesh(new THREE.BoxGeometry(w * 0.14, 0.02, l * 0.24), accentMat);
  hoodStripe.position.set(0, h * 0.06, l * 0.33);
  if (spec.silhouette !== 'formula') {
    chassisGroup.add(hoodStripe);
  }

  // Build 4 animated wheel assemblies
  const halfTrack = spec.physics.trackWidth * 0.5;
  const halfBase = spec.physics.wheelBase * 0.5;
  const wheelY = -h * 0.22;

  const wheelDefs: [number, number, number][] = [
    [halfTrack, wheelY, halfBase],
    [-halfTrack, wheelY, halfBase],
    [halfTrack, wheelY, -halfBase],
    [-halfTrack, wheelY, -halfBase],
  ];

  const wheels = wheelDefs.map(([wx, wy, wz], idx) => {
    const steerPivot = new THREE.Group();
    const restPos = new THREE.Vector3(wx, wy, wz);
    steerPivot.position.copy(restPos);

    const spinGroup = new THREE.Group();
    const wheelVisual = createWheelMesh(
      spec.physics.wheelRadius,
      spec.physics.wheelWidth * (idx >= 2 ? 1.12 : 1.0),
      customization.wheelId,
      customization.wheelColor,
      spec.accentColor
    );
    if (wx < 0) {
      wheelVisual.rotation.y = Math.PI;
    }
    spinGroup.add(wheelVisual);
    steerPivot.add(spinGroup);
    root.add(steerPivot);

    return { steerPivot, spinGroup, restPos };
  });

  const dispose = () => {
    plateTex.dispose();
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.geometry?.dispose();
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => m.dispose());
        } else {
          mesh.material?.dispose();
        }
      }
    });
  };

  return {
    root,
    chassisGroup,
    wheels,
    tailLightsMat,
    headLightSpotL,
    headLightSpotR,
    nitroFlames,
    dispose,
  };
}
