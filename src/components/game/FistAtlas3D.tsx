import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { ChevronDown, ChevronUp, Layers, RotateCcw } from "lucide-react";
import {
  FACTION_META,
  FIST_FLOORS,
  type FistFloorId,
} from "@/lib/game/fist-map";
import type { Faction } from "@/lib/game/sim/banquet";
import type { FactionState } from "@/lib/game/sim/factions";
import { cn } from "@/lib/utils";

interface FistAtlas3DProps {
  selectedFloor: FistFloorId | null;
  selectedFaction: Faction | null;
  highlightedFloor?: FistFloorId | null;
  leaderFloor?: FistFloorId | null;
  floorCounts: Record<FistFloorId, number>;
  factions: FactionState[];
  onSelectFloor: (id: FistFloorId) => void;
  onSelectFaction: (id: Faction) => void;
}

interface ProjectedTag {
  id: string;
  kind: "floor" | "faction";
  label: string;
  sub?: string;
  color: string;
  x: number;
  y: number;
  visible: boolean;
}

const _proj = new THREE.Vector3();
const _targetPos = new THREE.Vector3();
const _camGoal = new THREE.Vector3();
const _lookGoal = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3(1, 1, 1);

const DEFAULT_CAM = new THREE.Vector3(6.8, 5.4, 8.6);
const DEFAULT_TARGET = new THREE.Vector3(0, 2.35, 0);

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    if (!gl) return true;
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function treatyColor(treaty: FactionState["treaty"] | undefined): number {
  if (treaty === "alliance") return 0x4ea38e;
  if (treaty === "trade") return 0xd6a449;
  if (treaty === "armistice") return 0x5f93ba;
  return 0x7c4338;
}

function createFloorGridTexture(accentHex: string): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#191716";
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = "rgba(255,255,255,0.06)";
    ctx.lineWidth = 1;
    for (let i = 0; i <= 256; i += 32) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 256);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(256, i);
      ctx.stroke();
    }
    ctx.strokeStyle = accentHex;
    ctx.globalAlpha = 0.25;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(128, 128, 92, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 0.14;
    ctx.beginPath();
    ctx.arc(128, 128, 56, 0, Math.PI * 2);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d");
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 16, 128, 128, 120);
    grad.addColorStop(0, "rgba(0,0,0,0.68)");
    grad.addColorStop(0.55, "rgba(0,0,0,0.28)");
    grad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createConcreteBumpTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#808080";
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 1600; i += 1) {
      const x = Math.random() * 256;
      const y = Math.random() * 256;
      const v = Math.floor(96 + Math.random() * 64);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(x, y, 2 + Math.random() * 3, 2 + Math.random() * 3);
    }
    ctx.strokeStyle = "#484848";
    ctx.lineWidth = 1;
    for (let y = 0; y < 256; y += 64) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(256, y);
      ctx.stroke();
    }
    for (let x = 0; x < 256; x += 128) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 256);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  return tex;
}

function createBrushedMetalTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#808080";
    ctx.fillRect(0, 0, 256, 128);
    for (let y = 0; y < 128; y += 2) {
      const v = Math.floor(110 + Math.random() * 38);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(0, y, 256, 1);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export function FistAtlas3D({
  selectedFloor,
  selectedFaction,
  highlightedFloor,
  leaderFloor,
  floorCounts,
  factions,
  onSelectFloor,
  onSelectFaction,
}: FistAtlas3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [explode, setExplode] = useState(0.28);
  const [controlsOpen, setControlsOpen] = useState(true);
  const [tags, setTags] = useState<ProjectedTag[]>([]);
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const stateRef = useRef({
    selectedFloor,
    selectedFaction,
    highlightedFloor,
    leaderFloor,
    floorCounts,
    factions,
    explode,
    onSelectFloor,
    onSelectFaction,
  });
  stateRef.current = {
    selectedFloor,
    selectedFaction,
    highlightedFloor,
    leaderFloor,
    floorCounts,
    factions,
    explode,
    onSelectFloor,
    onSelectFaction,
  };

  const apiRef = useRef<{
    triggerUpdate: () => void;
    resetView: () => void;
    focusTarget: (kind: "floor" | "faction", id: string) => void;
  } | null>(null);

  // Trigger smooth re-render when props/explode change
  useEffect(() => {
    apiRef.current?.triggerUpdate();
  }, [selectedFloor, selectedFaction, highlightedFloor, leaderFloor, explode, factions, floorCounts]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const isSoftwareGl = detectSoftwareGl();
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: "high-performance",
      alpha: false,
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setClearColor(0x0b0a09, 1);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    const width = Math.max(mount.clientWidth, 120);
    const height = Math.max(mount.clientHeight, 120);
    renderer.setSize(width, height);
    mount.innerHTML = "";
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b0a09);
    scene.fog = new THREE.FogExp2(0x0b0a09, 0.042);

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 80);
    camera.position.copy(DEFAULT_CAM);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(DEFAULT_TARGET);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.enablePan = false;
    controls.minDistance = 5.2;
    controls.maxDistance = 17.5;
    controls.maxPolarAngle = Math.PI * 0.48;
    controls.minPolarAngle = 0.22;
    controls.update();

    // Studio warm/cool lighting rig
    const hemi = new THREE.HemisphereLight(0x9fb2c8, 0x2a2119, 0.65);
    scene.add(hemi);

    const key = new THREE.DirectionalLight(0xffdfb0, 1.85);
    key.position.set(8, 13, 9);
    if (!isSoftwareGl) {
      key.castShadow = true;
      key.shadow.mapSize.set(1024, 1024);
      key.shadow.camera.near = 2;
      key.shadow.camera.far = 36;
      const d = 8.5;
      key.shadow.camera.left = -d;
      key.shadow.camera.right = d;
      key.shadow.camera.top = d;
      key.shadow.camera.bottom = -d;
      key.shadow.bias = -0.0005;
      key.shadow.normalBias = 0.02;
    }
    scene.add(key);

    const rim = new THREE.DirectionalLight(0x7aa4c8, 0.72);
    rim.position.set(-9, 6, -8);
    scene.add(rim);

    const coreLight = new THREE.PointLight(0xe5a23a, 1.6, 11, 1.8);
    coreLight.position.set(0, 2.8, 0.9);
    scene.add(coreLight);

    // Track disposable resources
    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];
    const textures: THREE.Texture[] = [];

    const regGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      geometries.push(g);
      return g;
    };
    const regMat = <T extends THREE.Material>(m: T): T => {
      materials.push(m);
      return m;
    };
    const regTex = <T extends THREE.Texture>(t: T): T => {
      textures.push(t);
      return t;
    };

    // Procedural PBR bump textures
    const concreteBump = regTex(createConcreteBumpTexture());
    concreteBump.anisotropy = maxAniso;
    const brushedBump = regTex(createBrushedMetalTexture());
    brushedBump.anisotropy = maxAniso;

    // Shared PBR materials with varied roughness/metalness + tactile bump maps
    const darkSlateMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0x1e1b19,
        roughness: 0.88,
        metalness: 0.1,
        bumpMap: concreteBump,
        bumpScale: 0.035,
      }),
    );
    const brushedIronMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0x3b3835,
        roughness: 0.34,
        metalness: 0.84,
        bumpMap: brushedBump,
        bumpScale: 0.015,
      }),
    );
    const oxidizedBronzeMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0x806540,
        roughness: 0.38,
        metalness: 0.78,
        bumpMap: brushedBump,
        bumpScale: 0.012,
      }),
    );
    const glassDomeMat = regMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xd9cbb8,
        roughness: 0.12,
        metalness: 0.05,
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
      }),
    );
    const warmLampMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0xf4c772,
        emissive: 0xe39b2d,
        emissiveIntensity: 1.85,
        roughness: 0.2,
      }),
    );
    const emberMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0xd84e22,
        emissive: 0xc93814,
        emissiveIntensity: 1.9,
        roughness: 0.4,
      }),
    );
    const medGlowMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0x62b79e,
        emissive: 0x3e9b82,
        emissiveIntensity: 1.35,
        roughness: 0.25,
      }),
    );

    // Extended tactical underground ground plane + compass rings (no floating void)
    const ground = new THREE.Mesh(
      regGeo(new THREE.CircleGeometry(28, 64)),
      regMat(new THREE.MeshStandardMaterial({ color: 0x12100f, roughness: 0.94, metalness: 0.08 })),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.02;
    ground.receiveShadow = true;
    scene.add(ground);

    const shadowTex = regTex(createContactShadowTexture());
    const contactShadow = new THREE.Mesh(
      regGeo(new THREE.PlaneGeometry(7.2, 7.2)),
      regMat(
        new THREE.MeshBasicMaterial({
          map: shadowTex,
          transparent: true,
          depthWrite: false,
          opacity: 0.75,
        }),
      ),
    );
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.01;
    scene.add(contactShadow);

    // Tactical range rings on the ground
    for (const r of [3.1, 5.1, 7.2]) {
      const ring = new THREE.Mesh(
        regGeo(new THREE.RingGeometry(r - 0.025, r + 0.025, 72)),
        regMat(
          new THREE.MeshBasicMaterial({
            color: r === 5.1 ? 0x6c5940 : 0x342f2a,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: r === 5.1 ? 0.45 : 0.35,
            polygonOffset: true,
            polygonOffsetFactor: -1,
            polygonOffsetUnits: -1,
          }),
        ),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.02;
      scene.add(ring);
    }

    // Grounded foundation plinth under The Fist
    const plinth = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(2.65, 2.95, 0.24, 12)),
      darkSlateMat,
    );
    plinth.position.y = 0.12;
    plinth.receiveShadow = true;
    plinth.castShadow = true;
    scene.add(plinth);

    // Central elevator/service core shaft + moving lift car
    const coreShaft = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.42, 0.5, 5.4, 16)),
      brushedIronMat,
    );
    coreShaft.position.y = 2.72;
    scene.add(coreShaft);

    const liftTrack = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(0.14, 5.1, 0.08)),
      regMat(new THREE.MeshStandardMaterial({ color: 0x1a1715, roughness: 0.6, metalness: 0.7 })),
    );
    liftTrack.position.set(0, 2.72, 0.45);
    scene.add(liftTrack);

    const liftCar = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(0.32, 0.28, 0.22)),
      warmLampMat,
    );
    liftCar.position.set(0, 1.4, 0.48);
    scene.add(liftCar);

    // Subtle floating underground dust / ash motes
    const dustCount = isSoftwareGl ? 60 : 140;
    const dustPositions = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const r = 1.6 + Math.random() * 5.6;
      dustPositions[i * 3] = Math.cos(a) * r;
      dustPositions[i * 3 + 1] = 0.4 + Math.random() * 6.2;
      dustPositions[i * 3 + 2] = Math.sin(a) * r;
    }
    const dustGeo = regGeo(new THREE.BufferGeometry());
    dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPositions, 3));
    const dustMat = regMat(
      new THREE.PointsMaterial({
        color: 0xd9c29c,
        size: isSoftwareGl ? 0.065 : 0.055,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
      }),
    );
    const dustPoints = new THREE.Points(dustGeo, dustMat);
    scene.add(dustPoints);

    // Build 6 multi-part cutaway floors of The Fist
    interface FloorEntry {
      id: FistFloorId;
      group: THREE.Group;
      baseY: number;
      currentY: number;
      beaconMat: THREE.MeshStandardMaterial;
      shellMat: THREE.MeshStandardMaterial;
      leaderRing: THREE.Mesh;
      anchorY: number;
      radius: number;
    }

    const floorEntries: FloorEntry[] = [];
    const hitProxies: THREE.Object3D[] = [];
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);

    let yCursor = 0.24;
    for (const def of FIST_FLOORS) {
      const group = new THREE.Group();
      const floorBaseY = yCursor;
      yCursor += def.height + 0.06;

      const accentColor = new THREE.Color(def.accentHex);

      const gridTex = regTex(createFloorGridTexture(def.accentHex));
      gridTex.anisotropy = maxAniso;

      const slabMat = regMat(
        new THREE.MeshStandardMaterial({
          map: gridTex,
          roughness: 0.78,
          metalness: 0.22,
        }),
      );
      const shellMat = regMat(
        new THREE.MeshStandardMaterial({
          color: 0x2c2825,
          roughness: 0.48,
          metalness: 0.68,
          emissive: accentColor.clone().multiplyScalar(0.08),
          emissiveIntensity: 0.4,
        }),
      );
      const beaconMat = regMat(
        new THREE.MeshStandardMaterial({
          color: accentColor,
          emissive: accentColor,
          emissiveIntensity: 0.65,
          roughness: 0.3,
          metalness: 0.4,
        }),
      );

      // 1. Deck plate
      const slab = new THREE.Mesh(
        regGeo(new THREE.CylinderGeometry(def.radius, def.radius * 1.03, 0.14, 18)),
        slabMat,
      );
      slab.position.y = 0.07;
      slab.receiveShadow = true;
      slab.castShadow = true;
      group.add(slab);

      // 2. Cutaway ribbed back shell (230 deg arc so interior is clearly visible!)
      const wall = new THREE.Mesh(
        regGeo(new THREE.CylinderGeometry(def.radius, def.radius, def.height - 0.14, 24, 1, true, Math.PI * 0.45, Math.PI * 1.32)),
        regMat(
          new THREE.MeshStandardMaterial({
            color: 0x24201d,
            roughness: 0.62,
            metalness: 0.54,
            side: THREE.DoubleSide,
          }),
        ),
      );
      wall.position.y = 0.14 + (def.height - 0.14) / 2;
      group.add(wall);

      // 3. Outer bevel rim collar
      const rimCollar = new THREE.Mesh(
        regGeo(new THREE.TorusGeometry(def.radius * 1.01, 0.045, 8, 36)),
        shellMat,
      );
      rimCollar.rotation.x = Math.PI / 2;
      rimCollar.position.y = 0.12;
      group.add(rimCollar);

      // 4. Emissive indicator band (front-facing accent)
      const beacon = new THREE.Mesh(
        regGeo(new THREE.TorusGeometry(def.radius * 1.025, 0.024, 8, 36)),
        beaconMat,
      );
      beacon.rotation.x = Math.PI / 2;
      beacon.position.y = def.height - 0.05;
      group.add(beacon);

      // 5. Structural pillars via InstancedMesh (varied metal read)
      const pillarGeo = regGeo(new THREE.BoxGeometry(0.11, def.height - 0.1, 0.11));
      const pillars = new THREE.InstancedMesh(pillarGeo, brushedIronMat, 6);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + 0.3;
        const px = Math.cos(a) * (def.radius - 0.12);
        const pz = Math.sin(a) * (def.radius - 0.12);
        _quat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a);
        _mat4.compose(new THREE.Vector3(px, def.height * 0.5, pz), _quat, _scale);
        pillars.setMatrixAt(i, _mat4);
      }
      pillars.instanceMatrix.needsUpdate = true;
      pillars.computeBoundingSphere();
      group.add(pillars);

      // 6. Floor-specific architectural accents & interior miniatures
      if (def.id === "dome") {
        // Translucent reinforced Dome canopy + bronze structural ribs + lantern ring
        const domeCap = new THREE.Mesh(
          regGeo(new THREE.SphereGeometry(def.radius * 0.92, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.42)),
          glassDomeMat,
        );
        domeCap.position.y = def.height * 0.28;
        domeCap.renderOrder = 3;
        group.add(domeCap);

        for (let r = 0; r < 3; r += 1) {
          const rib = new THREE.Mesh(
            regGeo(new THREE.TorusGeometry(def.radius * 0.93, 0.032, 6, 30, Math.PI)),
            oxidizedBronzeMat,
          );
          rib.rotation.y = (r * Math.PI) / 3;
          rib.position.y = def.height * 0.28;
          group.add(rib);
        }
        for (let l = 0; l < 5; l += 1) {
          const la = (l / 5) * Math.PI * 1.4 - 0.6;
          const lantern = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.055, 8, 8)), warmLampMat);
          lantern.position.set(Math.cos(la) * def.radius * 0.56, 0.34, Math.sin(la) * def.radius * 0.56);
          group.add(lantern);
        }
      } else if (def.id === "surface") {
        // Heavy Surface Latch hatch, radar mast, and Eastern Wall bastion crenellations
        const latch = new THREE.Mesh(
          regGeo(new THREE.CylinderGeometry(0.68, 0.78, 0.26, 8)),
          oxidizedBronzeMat,
        );
        latch.position.set(0, def.height + 0.08, 0);
        group.add(latch);

        const hatchRing = new THREE.Mesh(
          regGeo(new THREE.TorusGeometry(0.45, 0.04, 8, 24)),
          brushedIronMat,
        );
        hatchRing.rotation.x = Math.PI / 2;
        hatchRing.position.set(0, def.height + 0.22, 0);
        group.add(hatchRing);

        const wallFin = new THREE.Mesh(
          regGeo(new THREE.BoxGeometry(0.24, 0.58, 1.38)),
          shellMat,
        );
        wallFin.position.set(def.radius * 0.85, def.height * 0.65, 0);
        group.add(wallFin);

        const dishPost = new THREE.Mesh(
          regGeo(new THREE.CylinderGeometry(0.04, 0.05, 0.62, 8)),
          brushedIronMat,
        );
        dishPost.position.set(-0.75, def.height + 0.22, 0.28);
        group.add(dishPost);
        const dish = new THREE.Mesh(
          regGeo(new THREE.ConeGeometry(0.24, 0.14, 12, 1, true)),
          oxidizedBronzeMat,
        );
        dish.rotation.z = -Math.PI * 0.35;
        dish.position.set(-0.72, def.height + 0.52, 0.28);
        group.add(dish);
      } else if (def.id === "command") {
        // Council briefing table + warm lamp + radio antenna spire with amber beacon
        const table = new THREE.Mesh(
          regGeo(new THREE.CylinderGeometry(0.56, 0.52, 0.12, 6)),
          oxidizedBronzeMat,
        );
        table.position.set(0.35, 0.22, 0.72);
        group.add(table);

        const mapPlate = new THREE.Mesh(
          regGeo(new THREE.CylinderGeometry(0.4, 0.4, 0.03, 6)),
          warmLampMat,
        );
        mapPlate.position.set(0.35, 0.29, 0.72);
        group.add(mapPlate);

        const mast = new THREE.Mesh(
          regGeo(new THREE.CylinderGeometry(0.03, 0.055, 1.25, 8)),
          oxidizedBronzeMat,
        );
        mast.position.set(-def.radius * 0.72, def.height + 0.35, -def.radius * 0.35);
        group.add(mast);

        const mastTip = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.065, 8, 8)), warmLampMat);
        mastTip.position.set(-def.radius * 0.72, def.height + 0.98, -def.radius * 0.35);
        group.add(mastTip);
      } else if (def.id === "mid") {
        // Archive shelf stacks + green-lit infirmary bay
        for (let s = 0; s < 3; s += 1) {
          const shelf = new THREE.Mesh(
            regGeo(new THREE.BoxGeometry(0.16, 0.44, 0.52)),
            darkSlateMat,
          );
          shelf.position.set(-0.98 + s * 0.26, 0.36, 0.68);
          group.add(shelf);
        }
        const medPad = new THREE.Mesh(
          regGeo(new THREE.BoxGeometry(0.52, 0.14, 0.3)),
          medGlowMat,
        );
        medPad.position.set(0.88, 0.22, 0.58);
        group.add(medPad);
      } else if (def.id === "core") {
        // Riveted cistern tanks + glowing forge hearth
        for (let i = 0; i < 2; i += 1) {
          const tank = new THREE.Mesh(
            regGeo(new THREE.CylinderGeometry(0.26, 0.26, 0.46, 14)),
            regMat(new THREE.MeshStandardMaterial({ color: 0x3b6c75, roughness: 0.38, metalness: 0.6 })),
          );
          tank.position.set(0.95, 0.36, i === 0 ? -0.55 : 0.55);
          group.add(tank);
        }
        const forgeBase = new THREE.Mesh(
          regGeo(new THREE.BoxGeometry(0.68, 0.34, 0.48)),
          darkSlateMat,
        );
        forgeBase.position.set(-0.92, 0.3, 0.52);
        group.add(forgeBase);
        const forgeCore = new THREE.Mesh(
          regGeo(new THREE.BoxGeometry(0.42, 0.16, 0.14)),
          emberMat,
        );
        forgeCore.position.set(-0.92, 0.32, 0.72);
        group.add(forgeCore);
      } else if (def.id === "base") {
        // Twin rail spurs + parked armored railcar + supply crates
        for (const offset of [-0.28, 0.28]) {
          const rail = new THREE.Mesh(
            regGeo(new THREE.BoxGeometry(3.2, 0.07, 0.09)),
            brushedIronMat,
          );
          rail.position.set(0, 0.05, def.radius * 0.9 + 0.9 + offset * 0.4);
          rail.rotation.y = Math.PI / 2;
          group.add(rail);
        }
        const railcar = new THREE.Mesh(
          regGeo(new THREE.BoxGeometry(0.56, 0.34, 1.05)),
          oxidizedBronzeMat,
        );
        railcar.position.set(0, 0.26, def.radius * 0.85 + 0.65);
        group.add(railcar);
        const crate = new THREE.Mesh(
          regGeo(new THREE.BoxGeometry(0.32, 0.24, 0.32)),
          darkSlateMat,
        );
        crate.position.set(0.85, 0.26, 0.82);
        group.add(crate);
      }

      // Crisp leader location ring (shown on the floor where Christian Red IV currently stands)
      const leaderRing = new THREE.Mesh(
        regGeo(new THREE.TorusGeometry(def.radius * 1.11, 0.035, 8, 42)),
        regMat(
          new THREE.MeshBasicMaterial({
            color: 0xf6c453,
            transparent: true,
            opacity: 0.95,
          }),
        ),
      );
      leaderRing.rotation.x = Math.PI / 2;
      leaderRing.position.y = 0.09;
      leaderRing.visible = stateRef.current.leaderFloor === def.id;
      group.add(leaderRing);

      // Layer-1 invisible hit proxy for fast raycasting
      const proxy = new THREE.Mesh(
        regGeo(new THREE.CylinderGeometry(def.radius * 1.08, def.radius * 1.08, def.height + 0.08, 12)),
        regMat(new THREE.MeshBasicMaterial({ visible: false })),
      );
      proxy.position.y = def.height * 0.5;
      proxy.layers.set(1);
      proxy.userData = { kind: "floor", id: def.id };
      group.add(proxy);
      hitProxies.push(proxy);

      group.position.y = floorBaseY;
      scene.add(group);

      floorEntries.push({
        id: def.id,
        group,
        baseY: floorBaseY,
        currentY: floorBaseY,
        beaconMat,
        shellMat,
        leaderRing,
        anchorY: def.height * 0.5,
        radius: def.radius,
      });
    }

    // Build 4 surrounding orbital faction nodes + treaty arc group
    interface FactionEntry {
      id: Faction;
      group: THREE.Group;
      pos: THREE.Vector3;
      beaconMat: THREE.MeshStandardMaterial;
      diamond: THREE.Mesh;
    }

    const factionEntries: FactionEntry[] = [];
    const arcGroup = new THREE.Group();
    scene.add(arcGroup);

    const factionPosMap = new Map<Faction, THREE.Vector3>();
    factionPosMap.set("Red Claws", new THREE.Vector3(0, 1.5, 0));

    for (const fm of FACTION_META) {
      if (fm.id === "Red Claws") continue;
      const x = Math.cos(fm.angleRad) * fm.orbitRadius;
      const z = Math.sin(fm.angleRad) * fm.orbitRadius;
      const pos = new THREE.Vector3(x, 0, z);
      factionPosMap.set(fm.id, pos);

      const group = new THREE.Group();
      group.position.copy(pos);

      const fColor = new THREE.Color(fm.colorHex);
      const base = new THREE.Mesh(
        regGeo(new THREE.CylinderGeometry(0.46, 0.62, 0.24, 6)),
        darkSlateMat,
      );
      base.position.y = 0.12;
      base.castShadow = true;
      base.receiveShadow = true;
      group.add(base);

      const collar = new THREE.Mesh(
        regGeo(new THREE.TorusGeometry(0.54, 0.03, 8, 24)),
        oxidizedBronzeMat,
      );
      collar.rotation.x = Math.PI / 2;
      collar.position.y = 0.26;
      group.add(collar);

      const beaconMat = regMat(
        new THREE.MeshStandardMaterial({
          color: fColor,
          emissive: fColor,
          emissiveIntensity: 0.72,
          roughness: 0.28,
          metalness: 0.52,
        }),
      );

      const diamond = new THREE.Mesh(
        regGeo(new THREE.OctahedronGeometry(0.32, 0)),
        beaconMat,
      );
      diamond.position.y = 0.92;
      diamond.castShadow = true;
      group.add(diamond);

      const mast = new THREE.Mesh(
        regGeo(new THREE.CylinderGeometry(0.035, 0.06, 0.62, 8)),
        brushedIronMat,
      );
      mast.position.y = 0.52;
      group.add(mast);

      const proxy = new THREE.Mesh(
        regGeo(new THREE.CylinderGeometry(0.85, 0.85, 1.5, 8)),
        regMat(new THREE.MeshBasicMaterial({ visible: false })),
      );
      proxy.position.y = 0.75;
      proxy.layers.set(1);
      proxy.userData = { kind: "faction", id: fm.id };
      group.add(proxy);
      hitProxies.push(proxy);

      scene.add(group);
      factionEntries.push({ id: fm.id, group, pos, beaconMat, diamond });
    }

    // Build diplomatic/dependency arcs + animated courier pulse beads
    interface ArcPulse {
      mesh: THREE.Mesh;
      curve: THREE.QuadraticBezierCurve3;
      phase: number;
      speed: number;
    }
    const arcPulses: ArcPulse[] = [];
    const pulseGeo = regGeo(new THREE.SphereGeometry(0.085, 8, 8));

    function rebuildArcs(list: FactionState[]) {
      arcPulses.length = 0;
      while (arcGroup.children.length > 0) {
        const ch = arcGroup.children.pop();
        if (ch instanceof THREE.Line) {
          ch.geometry.dispose();
          if (ch.material instanceof THREE.Material) ch.material.dispose();
        } else if (ch instanceof THREE.Mesh) {
          if (ch.material instanceof THREE.Material) ch.material.dispose();
        }
      }
      let idx = 0;
      for (const f of list) {
        if (f.id === "Red Claws") continue;
        const start = factionPosMap.get(f.id);
        if (!start) continue;

        const targets: Faction[] = f.dependsOn?.length ? f.dependsOn : ["Red Claws"];
        const color = treatyColor(f.treaty);
        for (const tId of targets) {
          const end = factionPosMap.get(tId);
          if (!end || tId === f.id) continue;
          const p0 = new THREE.Vector3(start.x, 0.75, start.z);
          const p2 = new THREE.Vector3(end.x, tId === "Red Claws" ? 1.85 : 0.75, end.z);
          const mid = p0.clone().lerp(p2, 0.5);
          mid.y += tId === "Red Claws" ? 0.85 : 1.05;
          const curve = new THREE.QuadraticBezierCurve3(p0, mid, p2);
          const pts = curve.getPoints(24);
          const geo = new THREE.BufferGeometry().setFromPoints(pts);
          const mat = new THREE.LineBasicMaterial({
            color,
            transparent: true,
            opacity: stateRef.current.selectedFaction === f.id || stateRef.current.selectedFaction === tId ? 0.95 : 0.52,
          });
          arcGroup.add(new THREE.Line(geo, mat));

          const beadMat = new THREE.MeshBasicMaterial({ color });
          const bead = new THREE.Mesh(pulseGeo, beadMat);
          arcGroup.add(bead);
          arcPulses.push({
            mesh: bead,
            curve,
            phase: (idx * 0.27) % 1,
            speed: 0.16 + (idx % 3) * 0.04,
          });
          idx += 1;
        }
      }
    }

    rebuildArcs(stateRef.current.factions);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Camera preset transition state
    let transitionActive = false;
    let camTransitionGoal = DEFAULT_CAM.clone();
    let targetTransitionGoal = DEFAULT_TARGET.clone();
    let hoveredKey: string | null = null;

    controls.addEventListener("start", () => {
      transitionActive = false;
    });

    // On-demand coalesced rendering loop (software WebGL safe!)
    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let lastTime = performance.now();
    let disposed = false;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const st = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (st === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function updateProjectedTags() {
      const w = renderer.domElement.clientWidth;
      const h = renderer.domElement.clientHeight;
      if (w < 10 || h < 10) return;

      const next: ProjectedTag[] = [];
      for (const fe of floorEntries) {
        const def = FIST_FLOORS.find((f) => f.id === fe.id)!;
        _proj.set(-fe.radius * 0.92, fe.currentY + fe.anchorY, fe.radius * 0.52);
        _proj.project(camera);
        const visible = _proj.z >= -1 && _proj.z <= 1;
        next.push({
          id: fe.id,
          kind: "floor",
          label: def.levelTag,
          sub: `${stateRef.current.floorCounts[fe.id] ?? 0}`,
          color: def.accentHex,
          x: ((_proj.x + 1) / 2) * w,
          y: (-(_proj.y - 1) / 2) * h,
          visible,
        });
      }
      for (const fac of factionEntries) {
        const fm = FACTION_META.find((m) => m.id === fac.id)!;
        _proj.set(fac.pos.x, 1.55, fac.pos.z);
        _proj.project(camera);
        const visible = _proj.z >= -1 && _proj.z <= 1;
        next.push({
          id: fac.id,
          kind: "faction",
          label: fm.shortLabel,
          color: fm.colorHex,
          x: ((_proj.x + 1) / 2) * w,
          y: (-(_proj.y - 1) / 2) * h,
          visible,
        });
      }
      setTags(next);
    }

    function stepAndRender() {
      if (disposed) return;
      renderDirty = false;

      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.08);
      lastTime = now;

      let stillMoving = false;
      const st = stateRef.current;

      // Smoothly damp floor exploded positions, emissive highlights & leader marker ring
      for (let i = 0; i < floorEntries.length; i++) {
        const fe = floorEntries[i];
        const targetY = fe.baseY + i * st.explode * 0.78;
        if (Math.abs(fe.currentY - targetY) > 0.004) {
          fe.currentY = THREE.MathUtils.damp(fe.currentY, targetY, 8.5, dt);
          fe.group.position.y = fe.currentY;
          stillMoving = true;
        }
        fe.leaderRing.visible = st.leaderFloor === fe.id;
        const active = st.selectedFloor === fe.id;
        const hi = st.highlightedFloor === fe.id;
        const hov = hoveredKey === `floor:${fe.id}`;
        const desiredEmissive = active ? 2.2 : hi ? 1.7 : hov ? 1.35 : 0.45;
        fe.beaconMat.emissiveIntensity = THREE.MathUtils.damp(
          fe.beaconMat.emissiveIntensity,
          desiredEmissive,
          10,
          dt,
        );
        fe.shellMat.emissiveIntensity = active ? 1.25 : hov ? 0.75 : 0.35;
      }

      // Live ambient motion: elevator car, gentle dust drift, and courier beads on treaty arcs
      const elapsed = now * 0.001;
      const topY = floorEntries.length ? floorEntries[floorEntries.length - 1].currentY + 0.55 : 4.8;
      liftCar.position.y = 0.75 + (Math.sin(elapsed * 0.42) * 0.5 + 0.5) * Math.max(2.2, topY - 1.1);
      dustPoints.rotation.y = elapsed * 0.018;
      for (const pulse of arcPulses) {
        const u = (pulse.phase + elapsed * pulse.speed) % 1;
        pulse.curve.getPoint(u, pulse.mesh.position);
      }
      if (!isSoftwareGl) {
        stillMoving = true;
      }

      // Highlight faction nodes
      for (const fac of factionEntries) {
        const active = st.selectedFaction === fac.id;
        const hov = hoveredKey === `faction:${fac.id}`;
        const desiredEm = active ? 2.1 : hov ? 1.4 : 0.68;
        fac.beaconMat.emissiveIntensity = THREE.MathUtils.damp(
          fac.beaconMat.emissiveIntensity,
          desiredEm,
          10,
          dt,
        );
        const sTarget = active ? 1.26 : hov ? 1.12 : 1.0;
        const curS = fac.diamond.scale.x;
        if (Math.abs(curS - sTarget) > 0.005) {
          const ns = THREE.MathUtils.damp(curS, sTarget, 9, dt);
          fac.diamond.scale.setScalar(ns);
          stillMoving = true;
        }
      }

      // Smooth camera preset transition
      if (transitionActive) {
        camera.position.x = THREE.MathUtils.damp(camera.position.x, camTransitionGoal.x, 6.5, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, camTransitionGoal.y, 6.5, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, camTransitionGoal.z, 6.5, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, targetTransitionGoal.x, 6.5, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, targetTransitionGoal.y, 6.5, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, targetTransitionGoal.z, 6.5, dt);
        if (
          camera.position.distanceTo(camTransitionGoal) < 0.04 &&
          controls.target.distanceTo(targetTransitionGoal) < 0.04
        ) {
          transitionActive = false;
        } else {
          stillMoving = true;
        }
      }

      controls.update();
      renderer.render(scene, camera);
      updateProjectedTags();

      const finish = () => {
        renderBusy = false;
        if (renderDirty || stillMoving) {
          requestRender();
        }
      };

      if (isSoftwareGl) afterDraw(finish);
      else finish();
    }

    function requestRender() {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(stepAndRender);
    }

    controls.addEventListener("change", requestRender);

    // Raycasting helpers
    const mouseNdc = new THREE.Vector2();
    let downX = 0;
    let downY = 0;
    let lastMove = 0;

    function pick(clientX: number, clientY: number): { kind: "floor" | "faction"; id: string } | null {
      const rect = renderer.domElement.getBoundingClientRect();
      mouseNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      mouseNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(mouseNdc, camera);
      const hits = raycaster.intersectObjects(hitProxies, false);
      if (!hits.length) return null;
      const ud = hits[0].object.userData as { kind?: "floor" | "faction"; id?: string };
      if (!ud.kind || !ud.id) return null;
      return { kind: ud.kind, id: ud.id };
    }

    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };

    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastMove < 50) return;
      lastMove = now;
      const hit = pick(e.clientX, e.clientY);
      const nextKey = hit ? `${hit.kind}:${hit.id}` : null;
      if (nextKey !== hoveredKey) {
        hoveredKey = nextKey;
        setHoveredId(nextKey);
        renderer.domElement.style.cursor = hit ? "pointer" : "grab";
        requestRender();
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
      const hit = pick(e.clientX, e.clientY);
      if (!hit) return;
      if (hit.kind === "floor") {
        stateRef.current.onSelectFloor(hit.id as FistFloorId);
        apiRef.current?.focusTarget("floor", hit.id);
      } else {
        stateRef.current.onSelectFaction(hit.id as Faction);
        apiRef.current?.focusTarget("faction", hit.id);
      }
    };

    renderer.domElement.style.cursor = "grab";
    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    renderer.domElement.addEventListener("pointermove", onPointerMove);
    renderer.domElement.addEventListener("pointerup", onPointerUp);

    const onResize = () => {
      if (!mount || disposed) return;
      const w = Math.max(mount.clientWidth, 120);
      const h = Math.max(mount.clientHeight, 120);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(mount);

    apiRef.current = {
      triggerUpdate: () => {
        rebuildArcs(stateRef.current.factions);
        requestRender();
      },
      resetView: () => {
        camTransitionGoal.copy(DEFAULT_CAM);
        targetTransitionGoal.copy(DEFAULT_TARGET);
        transitionActive = true;
        requestRender();
      },
      focusTarget: (kind, id) => {
        if (kind === "floor") {
          const fe = floorEntries.find((f) => f.id === id);
          if (!fe) return;
          const y = fe.baseY + floorEntries.indexOf(fe) * stateRef.current.explode * 0.78 + fe.anchorY;
          targetTransitionGoal.set(0, y, 0);
          _targetPos.copy(camera.position).sub(controls.target).normalize();
          camTransitionGoal.copy(targetTransitionGoal).addScaledVector(_targetPos, 8.6);
          camTransitionGoal.y = Math.max(camTransitionGoal.y, y + 2.4);
          transitionActive = true;
          requestRender();
        } else {
          const fac = factionEntries.find((f) => f.id === id);
          if (!fac) return;
          _camGoal.set(fac.pos.x * 0.55, 1.0, fac.pos.z * 0.55);
          _lookGoal.set(fac.pos.x * 1.45 + 2.5, 4.6, fac.pos.z * 1.45 + 2.5);
          targetTransitionGoal.copy(_camGoal);
          camTransitionGoal.copy(_lookGoal);
          transitionActive = true;
          requestRender();
        }
      },
    };

    requestRender();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      controls.dispose();
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointermove", onPointerMove);
      renderer.domElement.removeEventListener("pointerup", onPointerUp);
      while (arcGroup.children.length > 0) {
        const ch = arcGroup.children.pop();
        if (ch instanceof THREE.Line) {
          ch.geometry.dispose();
          if (ch.material instanceof THREE.Material) ch.material.dispose();
        } else if (ch instanceof THREE.Mesh) {
          if (ch.material instanceof THREE.Material) ch.material.dispose();
        }
      }
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
      renderer.dispose();
      apiRef.current = null;
    };
  }, []);

  return (
    <div className="relative h-[300px] w-full shrink-0 overflow-hidden border-b border-line bg-[#0b0a09] select-none sm:h-[320px]">
      {/* Isolated WebGL mount container */}
      <div ref={mountRef} className="h-full w-full" />

      {/* Static minimal top-left spec badge */}
      <div className="pointer-events-none absolute left-2.5 top-2 rounded border border-line-strong/80 bg-[#0d0c0b]/90 px-2 py-1">
        <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-amber-200">
          The Fist · 3D Atlas
        </p>
        <p className="font-mono text-[8px] uppercase tracking-[0.12em] text-fg-subtle">
          Drag to orbit · Click floor or faction
        </p>
      </div>

      {/* Projected 2D interactive floor & faction tags (static, no backdrop-filter) */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {tags.map((t) => {
          if (!t.visible) return null;
          const isSelected =
            (t.kind === "floor" && selectedFloor === t.id) ||
            (t.kind === "faction" && selectedFaction === t.id);
          const isHovered = hoveredId === `${t.kind}:${t.id}`;
          const isSearchHit = t.kind === "floor" && highlightedFloor === t.id;
          return (
            <button
              key={`${t.kind}-${t.id}`}
              type="button"
              onClick={() => {
                if (t.kind === "floor") {
                  onSelectFloor(t.id as FistFloorId);
                  apiRef.current?.focusTarget("floor", t.id);
                } else {
                  onSelectFaction(t.id as Faction);
                  apiRef.current?.focusTarget("faction", t.id);
                }
              }}
              style={{
                left: `${t.x}px`,
                top: `${t.y}px`,
                borderColor: isSelected || isSearchHit || isHovered ? t.color : "rgba(255,255,255,0.16)",
              }}
              className={cn(
                "pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 rounded border px-1.5 py-0.5 font-mono text-[8px] uppercase tracking-[0.12em] transition-colors",
                isSelected || isSearchHit
                  ? "bg-[#1a1714] text-fg shadow-sm"
                  : "bg-[#0d0c0b]/85 text-fg-muted hover:text-fg",
              )}
            >
              <span
                className="mr-1 inline-block size-1.5 rounded-full align-middle"
                style={{ backgroundColor: t.color }}
              />
              <span className="align-middle">{t.label}</span>
              {t.sub !== undefined ? (
                <span className="ml-1 align-middle text-amber-200">{t.sub}</span>
              ) : null}
              {t.kind === "floor" && leaderFloor === t.id ? (
                <span className="ml-1 align-middle text-[7px] text-amber-300">★</span>
              ) : null}
            </button>
          );
        })}
      </div>

      {/* Unified collapsible bottom control dock */}
      <div className="pointer-events-none absolute bottom-2 left-1/2 flex w-[min(94%,380px)] -translate-x-1/2 flex-col items-center gap-1">
        <button
          type="button"
          onClick={() => setControlsOpen((v) => !v)}
          className="pointer-events-auto inline-flex items-center gap-1 rounded border border-line-strong/80 bg-[#0d0c0b]/92 px-2 py-0.5 font-mono text-[8px] uppercase tracking-[0.16em] text-fg-muted hover:text-fg"
        >
          {controlsOpen ? <ChevronDown className="size-3" /> : <ChevronUp className="size-3" />}
          {controlsOpen ? "Hide" : "Controls"}
        </button>

        {controlsOpen ? (
          <div className="pointer-events-auto flex w-full items-center gap-2 rounded-md border border-line-strong/80 bg-[#0e0d0c]/92 px-2.5 py-1.5">
            <Layers className="size-3.5 shrink-0 text-amber-200" />
            <span className="shrink-0 font-mono text-[8px] uppercase tracking-[0.14em] text-fg-subtle">
              Expand
            </span>
            <input
              type="range"
              min={0}
              max={0.85}
              step={0.05}
              value={explode}
              onChange={(e) => setExplode(Number(e.target.value))}
              aria-label="Expand tower floors"
              className="h-1 flex-1 cursor-pointer accent-amber-400"
            />
            <button
              type="button"
              onClick={() => {
                setExplode(0.28);
                apiRef.current?.resetView();
              }}
              className="inline-flex shrink-0 items-center gap-1 rounded border border-line-strong px-1.5 py-0.5 font-mono text-[8px] uppercase tracking-[0.12em] text-fg-muted hover:border-amber-400/60 hover:text-fg"
            >
              <RotateCcw className="size-2.5" /> Reset
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
