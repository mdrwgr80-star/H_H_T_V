import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { getCarById } from '../data/cars';
import {
  CameraMode,
  CarCustomization,
  CarSpec,
  GameMode,
  GameSettings,
  LiveTelemetry,
} from '../types/game';
import { ProceduralAudioEngine } from './audioEngine';
import { buildProceduralCar, BuiltCar } from './carBuilder';
import { createProceduralTextures, ProceduralTextureSet } from './textures';
import { buildIranianWorld, BuiltWorld } from './worldBuilder';

export interface InputState {
  throttle: number; // 0..1
  brake: number; // 0..1
  steer: number; // -1 (right) .. +1 (left)
  handbrake: boolean;
}

export interface EngineCallbacks {
  onTelemetry: (t: LiveTelemetry) => void;
  onModeReward: (money: number, xp: number, isRaceWin: boolean, isMission: boolean, driftScore: number) => void;
  onDistanceTick: (kmDelta: number) => void;
  onDirtyTick: (dirtDelta: number, damageDelta: number) => void;
  onFacilityAction: (type: 'gas' | 'wash' | 'repair' | 'showroom') => void;
}

// Reusable scratch math objects (zero GC in loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _camTargetPos = new THREE.Vector3();
const _camLookAt = new THREE.Vector3();
const _fogDay = new THREE.Color(0x9ec5e8);
const _fogSunset = new THREE.Color(0xd98a5c);
const _fogNight = new THREE.Color(0x0b1120);
const _lobbyBg = new THREE.Color(0x0d1017);

const STREET_RACE_POINTS: Array<[number, number]> = [
  [0, -90],
  [140, -140],
  [140, 0],
  [140, 140],
  [0, 140],
  [-140, 140],
  [-140, 0],
  [-140, -140],
  [0, -140],
  [0, 0],
];

const TIME_TRIAL_POINTS: Array<[number, number]> = [
  [300, -255],
  [365, -320],
  [300, -385],
  [235, -320],
  [300, -255],
];

const CAREER_MISSIONS: Array<{ title: string; pickup: [number, number]; dropoff: [number, number]; reward: number }> = [
  { title: 'تحویل قطعه از نمایشگاه به تعمیرگاه', pickup: [-70, -58], dropoff: [82, -68], reward: 12_000_000 },
  { title: 'رساندن مسافر ویژه از میدان آزادی به پیست', pickup: [0, 32], dropoff: [300, -245], reward: 18_000_000 },
  { title: 'انتقال محموله به روستای جنوبی', pickup: [-82, 72], dropoff: [65, 340], reward: 22_000_000 },
];

export class DrivingEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private orbitControls: OrbitControls;
  private textures: ProceduralTextureSet;
  private world: BuiltWorld;
  private showroomGroup: THREE.Group;
  private turntableMesh: THREE.Mesh;
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private audio = new ProceduralAudioEngine();

  private isSoftwareGl: boolean;
  private frameId = 0;
  private disposed = false;
  private lastTime = performance.now();
  private accumulator30Fps = 0;

  // Scene mode: 'lobby' vs 'driving'
  private sceneMode: 'lobby' | 'driving' = 'lobby';
  private activeCarSpec: CarSpec;
  private activeCust: CarCustomization;
  private builtCar: BuiltCar | null = null;

  // Vehicle physics state
  private carPos = new THREE.Vector3(0, 0, 28);
  private carYaw = 0; // radians, 0 = facing +Z
  private velX = 0;
  private velZ = 0;
  private speedSigned = 0;
  private steerAngle = 0;
  private wheelSpinAngle = 0;
  private bodyPitch = 0;
  private bodyRoll = 0;
  private rpm = 900;
  private gear = 1; // -1 = R, 0 = N, 1..6
  private fuel = 100;
  private health = 100;
  private headlightsOn = false;
  private doorsOpen = false;
  private hoodOpen = false;
  private doorsFactor = 0;
  private hoodFactor = 0;
  private cameraMode: CameraMode = 'chase';
  private shakeIntensity = 0;

  // Drift & scoring
  private driftScore = 0;
  private currentDriftCombo = 0;
  private driftTimer = 0;
  private totalDistAccum = 0;
  private facilityCooldown = 0;

  // Input state
  private keys: Record<string, boolean> = {};
  private touchInput: InputState = { throttle: 0, brake: 0, steer: 0, handbrake: false };

  // Game Mode state
  private gameMode: GameMode = 'free_roam';
  private modeActive = false;
  private modeFinished = false;
  private modeTimer = 0;
  private modeProgress = 0;
  private modeTarget = 1;
  private modeReward = 0;
  private modeTitle = 'رانندگی آزاد';
  private modeObjective = 'آزادانه در شهر و جاده‌ها رانندگی کنید';
  private activeCheckpoints: Array<[number, number]> = [];
  private careerIndex = 0;
  private careerStage: 'pickup' | 'dropoff' = 'pickup';
  private parkingTarget: { x: number; z: number; yaw: number } = { x: 80, z: 75, yaw: 0 };
  private parkingHoldTime = 0;

  // Pooled weather & smoke particles
  private weatherPoints: THREE.Points;
  private weatherPositions: Float32Array;
  private smokeGroup: THREE.Group;
  private smokeMeshes: Array<{ mesh: THREE.Mesh; life: number; vx: number; vy: number; vz: number }> = [];
  private smokeIndex = 0;

  // Settings & callbacks
  private settings: GameSettings;
  private callbacks: EngineCallbacks;
  private telemetryTimer = 0;

  constructor(
    container: HTMLElement,
    initialCar: CarSpec,
    initialCust: CarCustomization,
    initialSettings: GameSettings,
    callbacks: EngineCallbacks
  ) {
    this.container = container;
    this.activeCarSpec = initialCar;
    this.activeCust = { ...initialCust };
    this.settings = { ...initialSettings };
    this.callbacks = callbacks;

    // 1. Software WebGL probe
    this.isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    // 2. Renderer
    const renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.applyGraphicsQuality(renderer);
    container.appendChild(renderer.domElement);
    this.renderer = renderer;

    // 3. Scene & Environment Map (RoomEnvironment)
    const scene = new THREE.Scene();
    scene.background = _lobbyBg.clone();
    scene.fog = new THREE.FogExp2(0x0d1017, 0.0022);
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    this.scene = scene;

    // 4. Camera & OrbitControls (for 3D Lobby)
    const aspect = (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight);
    const camera = new THREE.PerspectiveCamera(52, aspect, 0.1, 1200);
    camera.position.set(4.6, 2.1, 5.2);
    this.camera = camera;

    const orbit = new OrbitControls(camera, renderer.domElement);
    orbit.enableDamping = !this.isSoftwareGl;
    orbit.dampingFactor = 0.06;
    orbit.minDistance = 3.2;
    orbit.maxDistance = 10.5;
    orbit.maxPolarAngle = Math.PI * 0.47;
    orbit.minPolarAngle = 0.15;
    orbit.target.set(0, 0.85, 0);
    orbit.autoRotate = !this.isSoftwareGl;
    orbit.autoRotateSpeed = 0.7;
    this.orbitControls = orbit;

    // 5. Three-Point + Studio Softbox Lighting
    this.hemiLight = new THREE.HemisphereLight(0xbae6fd, 0x3f2e21, 0.75);
    scene.add(this.hemiLight);

    const sun = new THREE.DirectionalLight(0xfff1d6, 1.8);
    sun.position.set(45, 75, 45);
    sun.castShadow = !this.isSoftwareGl;
    sun.shadow.mapSize.width = 1024;
    sun.shadow.mapSize.height = 1024;
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 200;
    const d = 55;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.02;
    scene.add(sun);
    scene.add(sun.target);
    this.sunLight = sun;

    this.rimLight = new THREE.DirectionalLight(0x93c5fd, 0.65);
    this.rimLight.position.set(-40, 25, -40);
    scene.add(this.rimLight);

    // 6. Procedural Textures & Showroom Stage
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAniso);

    this.showroomGroup = new THREE.Group();
    const showFloor = new THREE.Mesh(
      new THREE.CircleGeometry(28, 48),
      new THREE.MeshStandardMaterial({
        map: this.textures.showroomFloor,
        roughness: 0.25,
        metalness: 0.5,
      })
    );
    showFloor.rotation.x = -Math.PI / 2;
    showFloor.receiveShadow = true;
    this.showroomGroup.add(showFloor);

    const turntable = new THREE.Mesh(
      new THREE.CylinderGeometry(3.2, 3.4, 0.12, 48),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.2, metalness: 0.8 })
    );
    turntable.position.y = 0.06;
    turntable.receiveShadow = true;
    this.showroomGroup.add(turntable);
    this.turntableMesh = turntable;

    const ringGlow = new THREE.Mesh(
      new THREE.RingGeometry(3.22, 3.34, 48),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b, side: THREE.DoubleSide })
    );
    ringGlow.rotation.x = -Math.PI / 2;
    ringGlow.position.y = 0.125;
    this.showroomGroup.add(ringGlow);

    if (!this.isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      const softbox = new THREE.RectAreaLight(0xffffff, 4.5, 6, 3);
      softbox.position.set(0, 4.6, 2);
      softbox.lookAt(0, 0.6, 0);
      this.showroomGroup.add(softbox);
    }
    scene.add(this.showroomGroup);

    // 7. Open-World Map (hidden during lobby, shown on drive)
    this.world = buildIranianWorld(this.textures, maxAniso);
    this.world.root.visible = false;
    scene.add(this.world.root);

    // 8. Pooled Weather Particles (Rain/Snow)
    const pCount = 700;
    this.weatherPositions = new Float32Array(pCount * 3);
    for (let i = 0; i < pCount; i++) {
      this.weatherPositions[i * 3] = (Math.random() - 0.5) * 70;
      this.weatherPositions[i * 3 + 1] = Math.random() * 26;
      this.weatherPositions[i * 3 + 2] = (Math.random() - 0.5) * 70;
    }
    const wGeo = new THREE.BufferGeometry();
    wGeo.setAttribute('position', new THREE.BufferAttribute(this.weatherPositions, 3));
    const wMat = new THREE.PointsMaterial({
      color: 0xe2e8f0,
      size: 0.22,
      transparent: true,
      opacity: 0.72,
    });
    this.weatherPoints = new THREE.Points(wGeo, wMat);
    this.weatherPoints.visible = false;
    scene.add(this.weatherPoints);

    // 9. Pooled Tire Smoke Spheres
    this.smokeGroup = new THREE.Group();
    const smokeGeo = new THREE.SphereGeometry(0.32, 8, 8);
    for (let i = 0; i < 24; i++) {
      const m = new THREE.Mesh(
        smokeGeo,
        new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0, depthWrite: false })
      );
      m.visible = false;
      this.smokeGroup.add(m);
      this.smokeMeshes.push({ mesh: m, life: 0, vx: 0, vy: 0, vz: 0 });
    }
    scene.add(this.smokeGroup);

    // 10. Spawn Initial Selected Car
    this.rebuildCar(initialCar, initialCust);
    this.applyAtmosphere();

    if (!this.isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // 11. Bind Listeners
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
    renderer.domElement.addEventListener('webglcontextlost', this.onContextLost);

    this.startLoop();
  }

  private applyGraphicsQuality(renderer: THREE.WebGLRenderer): void {
    if (this.isSoftwareGl) {
      renderer.setPixelRatio(1);
      renderer.shadowMap.enabled = false;
      return;
    }
    const q = this.settings.graphicsQuality;
    const dpr = q === 'low' ? 1 : q === 'medium' ? Math.min(window.devicePixelRatio, 1.5) : Math.min(window.devicePixelRatio, 2);
    renderer.setPixelRatio(dpr);
    renderer.shadowMap.enabled = q !== 'low';
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  }

  public updateSettings(newSettings: GameSettings): void {
    this.settings = { ...newSettings };
    this.audio.setEnabled(this.settings.soundEnabled);
    this.applyGraphicsQuality(this.renderer);
    this.applyAtmosphere();
  }

  public setCar(spec: CarSpec, cust: CarCustomization): void {
    const needsRebuild = spec.id !== this.activeCarSpec.id || !this.builtCar;
    this.activeCarSpec = spec;
    this.activeCust = { ...cust };
    if (needsRebuild) {
      this.rebuildCar(spec, cust);
    }
  }

  public updateCustomization(cust: CarCustomization): void {
    this.activeCust = { ...cust };
  }

  private rebuildCar(spec: CarSpec, cust: CarCustomization): void {
    if (this.builtCar) {
      this.scene.remove(this.builtCar.root);
      this.builtCar.dispose();
    }
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.builtCar = buildProceduralCar(spec, cust, this.textures, maxAniso, this.isSoftwareGl);
    this.scene.add(this.builtCar.root);
    if (this.sceneMode === 'lobby') {
      this.builtCar.root.position.set(0, 0.12, 0);
      this.builtCar.root.rotation.set(0, 0.45, 0);
    } else {
      this.builtCar.root.position.copy(this.carPos);
      this.builtCar.root.rotation.set(0, this.carYaw, 0);
    }
  }

  public enterLobby(): void {
    this.sceneMode = 'lobby';
    this.showroomGroup.visible = true;
    this.world.root.visible = false;
    this.weatherPoints.visible = false;
    this.smokeGroup.visible = false;
    this.orbitControls.enabled = true;
    this.orbitControls.target.set(0, 0.85, 0);
    this.camera.fov = 48;
    this.camera.updateProjectionMatrix();
    this.camera.position.set(4.6, 2.0, 5.1);
    this.speedSigned = 0;
    this.velX = 0;
    this.velZ = 0;
    this.audio.updateEngine(false, 900, 0, 0, this.activeCarSpec.soundProfile);

    if (this.builtCar) {
      this.builtCar.root.position.set(0, 0.12, 0);
      this.builtCar.root.rotation.set(0, 0.45, 0);
      this.builtCar.bodyRig.rotation.set(0, 0, 0);
    }
    this.applyAtmosphere();
  }

  public startDriving(mode: GameMode): void {
    this.audio.init();
    this.sceneMode = 'driving';
    this.showroomGroup.visible = false;
    this.world.root.visible = true;
    this.smokeGroup.visible = true;
    this.orbitControls.enabled = false;
    this.doorsOpen = false;
    this.hoodOpen = false;
    this.doorsFactor = 0;
    this.hoodFactor = 0;

    this.setupGameMode(mode);
    this.applyAtmosphere();

    if (this.builtCar) {
      this.builtCar.root.position.copy(this.carPos);
      this.builtCar.root.rotation.set(0, this.carYaw, 0);
    }
    // Snap camera behind car on entry
    const backX = this.carPos.x - Math.sin(this.carYaw) * 6.5;
    const backZ = this.carPos.z - Math.cos(this.carYaw) * 6.5;
    this.camera.position.set(backX, this.carPos.y + 2.8, backZ);
    this.camera.lookAt(this.carPos.x, this.carPos.y + 1.0, this.carPos.z);
  }

  private setupGameMode(mode: GameMode): void {
    this.gameMode = mode;
    this.modeFinished = false;
    this.modeTimer = 0;
    this.modeProgress = 0;
    this.modeReward = 0;
    this.velX = 0;
    this.velZ = 0;
    this.speedSigned = 0;
    this.driftScore = 0;
    this.currentDriftCombo = 0;
    this.world.checkpointGroup.visible = false;
    this.world.parkingZoneMesh.visible = false;
    this.parkingHoldTime = 0;

    if (mode === 'free_roam') {
      this.modeActive = false;
      this.modeTitle = 'رانندگی آزاد';
      this.modeObjective = 'آزادانه در شهر، اتوبان، کوهستان و کویر رانندگی کنید';
      this.carPos.set(0, 0, 34);
      this.carYaw = 0;
    } else if (mode === 'street_race') {
      this.modeActive = true;
      this.modeTitle = 'مسابقه خیابانی';
      this.activeCheckpoints = STREET_RACE_POINTS;
      this.modeTarget = this.activeCheckpoints.length;
      this.modeObjective = 'از تمام چک‌پوینت‌های شهر با حداکثر سرعت عبور کنید';
      this.carPos.set(0, 0, -40);
      this.carYaw = Math.PI;
      this.placeCheckpoint(this.activeCheckpoints[0]);
    } else if (mode === 'drift') {
      this.modeActive = true;
      this.modeTitle = 'مسابقه دریفت';
      this.modeTarget = 5000;
      this.modeTimer = 90;
      this.modeObjective = 'در ۹۰ ثانیه حداقل ۵۰۰۰ امتیاز دریفت در پیست کسب کنید';
      this.carPos.set(300, 0, -260);
      this.carYaw = Math.PI;
    } else if (mode === 'drag') {
      this.modeActive = true;
      this.modeTitle = 'مسابقه شتاب (درگ ۴۰۰ متر)';
      this.modeTarget = 1;
      this.modeObjective = 'در اتوبان مستقیم ۴۰۰ متر تا خط پایان شتاب بگیرید!';
      this.carPos.set(-220, 0, -205);
      this.carYaw = Math.PI / 2;
      this.placeCheckpoint([220, -205]);
    } else if (mode === 'parking') {
      this.modeActive = true;
      this.modeTitle = 'تست پارک حرفه‌ای';
      this.modeTarget = 1;
      this.modeObjective = 'خودرو را داخل کادر سبز پارکینگ متوقف کنید';
      this.carPos.set(42, 0, 90);
      this.carYaw = 0;
      this.parkingTarget = { x: 74, z: 96, yaw: 0 };
      this.world.parkingZoneMesh.position.set(this.parkingTarget.x, 0.06, this.parkingTarget.z);
      this.world.parkingZoneMesh.visible = true;
    } else if (mode === 'time_trial') {
      this.modeActive = true;
      this.modeTitle = 'مسابقه با زمان (پیست)';
      this.activeCheckpoints = TIME_TRIAL_POINTS;
      this.modeTarget = this.activeCheckpoints.length;
      this.modeTimer = 60;
      this.modeObjective = 'دور کامل پیست را زیر ۶۰ ثانیه تمام کنید';
      this.carPos.set(245, 0, -260);
      this.carYaw = Math.PI / 4;
      this.placeCheckpoint(this.activeCheckpoints[0]);
    } else if (mode === 'career') {
      this.modeActive = true;
      const mission = CAREER_MISSIONS[this.careerIndex % CAREER_MISSIONS.length];
      this.modeTitle = `مأموریت: ${mission.title}`;
      this.careerStage = 'pickup';
      this.modeTarget = 2;
      this.modeObjective = 'به نقطه بارگیری/مسافر بروید';
      this.carPos.set(0, 0, 34);
      this.carYaw = 0;
      this.placeCheckpoint(mission.pickup);
    }
  }

  private placeCheckpoint(pt: [number, number]): void {
    this.world.checkpointGroup.position.set(pt[0], 0.1, pt[1]);
    this.world.checkpointGroup.visible = true;
  }

  public setTouchInput(partial: Partial<InputState>): void {
    this.touchInput = { ...this.touchInput, ...partial };
  }

  public cycleCamera(): void {
    const order: CameraMode[] = ['chase', 'far', 'hood', 'cockpit'];
    const idx = (order.indexOf(this.cameraMode) + 1) % order.length;
    this.cameraMode = order[idx];
  }

  public toggleHeadlights(): void {
    this.headlightsOn = !this.headlightsOn;
  }

  public toggleDoors(): void {
    this.doorsOpen = !this.doorsOpen;
  }

  public toggleHood(): void {
    this.hoodOpen = !this.hoodOpen;
  }

  public honk(): void {
    this.audio.playHorn(this.activeCarSpec.id === 'zamyad');
  }

  public shiftGear(delta: 1 | -1): void {
    if (this.settings.transmission !== 'manual') return;
    const next = THREE.MathUtils.clamp(this.gear + delta, -1, 6);
    if (next !== this.gear) {
      this.gear = next;
      this.audio.playShift(this.activeCarSpec.soundProfile === 'turbo4' || this.activeCust.turboLevel > 1);
    }
  }

  public refillFuel(): void {
    this.fuel = 100;
    this.audio.playChime();
  }

  public repairHealth(): void {
    this.health = 100;
    this.audio.playChime();
  }

  public teleportToCityCenter(): void {
    this.carPos.set(0, 0, 34);
    this.carYaw = 0;
    this.velX = 0;
    this.velZ = 0;
    this.speedSigned = 0;
  }

  private applyAtmosphere(): void {
    const tod = this.settings.timeOfDay;
    const isLobby = this.sceneMode === 'lobby';

    if (isLobby) {
      this.scene.background = _lobbyBg;
      if (this.scene.fog instanceof THREE.FogExp2) {
        this.scene.fog.color.copy(_lobbyBg);
        this.scene.fog.density = 0.015;
      }
      this.sunLight.color.setHex(0xfff5e4);
      this.sunLight.intensity = 1.9;
      this.sunLight.position.set(12, 18, 12);
      this.hemiLight.intensity = 0.85;
      return;
    }

    if (tod === 'day') {
      this.scene.background = _fogDay;
      if (this.scene.fog instanceof THREE.FogExp2) {
        this.scene.fog.color.copy(_fogDay);
        this.scene.fog.density = this.settings.weather === 'clear' ? 0.0014 : 0.0032;
      }
      this.sunLight.color.setHex(0xfff8e7);
      this.sunLight.intensity = 2.0;
      this.hemiLight.color.setHex(0xbae6fd);
      this.hemiLight.groundColor.setHex(0x57534e);
      this.hemiLight.intensity = 0.85;
    } else if (tod === 'sunset') {
      this.scene.background = _fogSunset;
      if (this.scene.fog instanceof THREE.FogExp2) {
        this.scene.fog.color.copy(_fogSunset);
        this.scene.fog.density = this.settings.weather === 'clear' ? 0.0018 : 0.0035;
      }
      this.sunLight.color.setHex(0xffb36b);
      this.sunLight.intensity = 1.65;
      this.hemiLight.color.setHex(0xfdba74);
      this.hemiLight.groundColor.setHex(0x3f2e21);
      this.hemiLight.intensity = 0.75;
    } else {
      // night
      this.scene.background = _fogNight;
      if (this.scene.fog instanceof THREE.FogExp2) {
        this.scene.fog.color.copy(_fogNight);
        this.scene.fog.density = 0.0028;
      }
      this.sunLight.color.setHex(0x93c5fd);
      this.sunLight.intensity = 0.48;
      this.hemiLight.color.setHex(0x1e293b);
      this.hemiLight.groundColor.setHex(0x0f172a);
      this.hemiLight.intensity = 0.55;
      this.headlightsOn = true;
    }

    // Weather visibility
    const showWeather = this.settings.weather !== 'clear';
    this.weatherPoints.visible = showWeather;
    const mat = this.weatherPoints.material as THREE.PointsMaterial;
    if (this.settings.weather === 'rain') {
      mat.color.setHex(0xbae6fd);
      mat.size = 0.18;
    } else {
      mat.color.setHex(0xffffff);
      mat.size = 0.34;
    }
  }

  private onResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    this.keys[e.code] = true;
    if (this.sceneMode !== 'driving') return;
    this.audio.init();
    if (e.code === 'KeyC') this.cycleCamera();
    if (e.code === 'KeyL') this.toggleHeadlights();
    if (e.code === 'KeyH') this.honk();
    if (e.code === 'KeyO') this.toggleDoors();
    if (e.code === 'KeyU') this.toggleHood();
    if (e.code === 'KeyE') this.shiftGear(1);
    if (e.code === 'KeyQ') this.shiftGear(-1);
    if (e.code === 'KeyR') this.teleportToCityCenter();
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys[e.code] = false;
  };

  private onWindowBlur = (): void => {
    this.keys = {};
  };

  private onContextLost = (e: Event): void => {
    e.preventDefault();
  };

  private startLoop(): void {
    const tick = () => {
      if (this.disposed) return;
      const now = performance.now();
      const rawDt = (now - this.lastTime) / 1000;

      if (this.settings.targetFps === 30 && !this.isSoftwareGl && rawDt < 1 / 32) {
        this.frameId = requestAnimationFrame(tick);
        return;
      }

      this.lastTime = now;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

      this.stepSimulation(dt);
      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.afterDraw(tick);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private stepSimulation(dt: number): void {
    // Smoothly animate articulated doors & hood
    this.doorsFactor = THREE.MathUtils.damp(this.doorsFactor, this.doorsOpen ? 1 : 0, 7, dt);
    this.hoodFactor = THREE.MathUtils.damp(this.hoodFactor, this.hoodOpen ? 1 : 0, 7, dt);

    if (this.sceneMode === 'lobby') {
      this.orbitControls.update();
      this.turntableMesh.rotation.y += dt * 0.12;
      if (this.builtCar) {
        this.builtCar.updateAppearance(
          this.activeCust,
          this.headlightsOn,
          false,
          this.doorsFactor,
          this.hoodFactor,
          Math.sin(performance.now() * 0.0012) * 0.16
        );
      }
      return;
    }

    // ================= DRIVING SIMULATION =================
    const throttleKey = this.keys['KeyW'] || this.keys['ArrowUp'] ? 1 : 0;
    const brakeKey = this.keys['KeyS'] || this.keys['ArrowDown'] ? 1 : 0;
    const leftKey = this.keys['KeyA'] || this.keys['ArrowLeft'] ? 1 : 0;
    const rightKey = this.keys['KeyD'] || this.keys['ArrowRight'] ? 1 : 0;
    const handbrake = Boolean(this.keys['Space'] || this.touchInput.handbrake);

    const throttle = Math.max(throttleKey, this.touchInput.throttle);
    const brake = Math.max(brakeKey, this.touchInput.brake);
    const rawSteer = THREE.MathUtils.clamp(leftKey - rightKey + this.touchInput.steer, -1, 1);

    const spec = this.activeCarSpec;
    const cust = this.activeCust;

    // Upgrade multipliers
    const engineMult = 1 + (cust.engineLevel - 1) * 0.16 + (cust.turboLevel - 1) * 0.12;
    const brakeMult = 1 + (cust.brakeLevel - 1) * 0.18;
    const maxSpeedMs = (spec.maxSpeedKmh * engineMult) / 3.6;

    // Forward & Right basis vectors (car faces +Z at yaw=0)
    const fwdX = Math.sin(this.carYaw);
    const fwdZ = Math.cos(this.carYaw);
    const rightX = Math.cos(this.carYaw);
    const rightZ = -Math.sin(this.carYaw);

    const forwardVel = this.velX * fwdX + this.velZ * fwdZ;
    const lateralVel = this.velX * rightX + this.velZ * rightZ;
    const speedMag = Math.hypot(this.velX, this.velZ);
    const speedKmh = speedMag * 3.6;

    // Fuel consumption (refillable at gas station)
    const outOfFuel = this.fuel <= 0.1;
    if (throttle > 0 && !outOfFuel) {
      this.fuel = Math.max(0, this.fuel - dt * 0.055 * (0.4 + throttle));
    }

    // Automatic or Manual gear logic
    if (this.settings.transmission === 'auto') {
      if (forwardVel < -0.5 && brake > 0) {
        this.gear = -1;
      } else if (speedKmh < 3 && brake > 0.2 && throttle === 0) {
        this.gear = -1;
      } else if (throttle > 0 || forwardVel >= 0) {
        const gearIdx = Math.min(6, Math.max(1, Math.floor((speedKmh / (spec.maxSpeedKmh * engineMult)) * 6) + 1));
        if (gearIdx !== this.gear && this.gear > 0) {
          this.audio.playShift(spec.soundProfile === 'turbo4' || cust.turboLevel > 1);
        }
        this.gear = gearIdx;
      }
    }

    // Steering angle (speed-sensitive + ABS modulation)
    const maxSteer = 0.56 - THREE.MathUtils.clamp(speedKmh / 380, 0, 0.34);
    const absActive = this.settings.abs && brake > 0.4 && speedKmh > 18;
    const steerEffectiveness = !this.settings.abs && brake > 0.7 && speedKmh > 25 ? 0.38 : 1.0;
    this.steerAngle = THREE.MathUtils.damp(
      this.steerAngle,
      rawSteer * maxSteer * steerEffectiveness,
      11,
      dt
    );

    // Longitudinal acceleration / braking / reverse
    let longAccel = 0;
    const accelPower = spec.acceleration * engineMult * (outOfFuel ? 0.15 : 1);
    let tcActive = false;

    if (this.gear === -1) {
      // Reverse gear
      if (brake > 0) longAccel -= accelPower * 0.55 * brake;
      if (throttle > 0) longAccel += spec.braking * brakeMult * throttle;
    } else if (this.gear === 0) {
      // Neutral
      if (brake > 0) longAccel -= Math.sign(forwardVel) * spec.braking * brakeMult * brake;
    } else {
      // Forward gears 1..6
      if (throttle > 0) {
        const gearLimit = (this.gear / 6) * maxSpeedMs;
        const capRatio = this.settings.transmission === 'manual' ? THREE.MathUtils.clamp(1 - forwardVel / Math.max(10, gearLimit), 0.05, 1.15) : THREE.MathUtils.clamp(1 - forwardVel / maxSpeedMs, 0.05, 1.1);
        longAccel += accelPower * throttle * capRatio;
        if (this.settings.tractionControl && Math.abs(lateralVel) > 4.5 && speedKmh > 25) {
          longAccel *= 0.65;
          tcActive = true;
        }
      }
      if (brake > 0) {
        if (forwardVel > 0.6) {
          longAccel -= spec.braking * brakeMult * brake;
        } else if (this.settings.transmission === 'auto') {
          longAccel -= accelPower * 0.52 * brake;
        }
      }
    }

    if (handbrake) {
      longAccel -= Math.sign(forwardVel) * spec.braking * 0.85;
    }

    // Rolling resistance + aero drag
    const drag = -forwardVel * 0.015 - forwardVel * Math.abs(forwardVel) * 0.00045;
    let newForwardVel = forwardVel + (longAccel + drag) * dt;
    newForwardVel = THREE.MathUtils.clamp(newForwardVel, -14, maxSpeedMs);

    // Lateral grip (drift physics!)
    const isRain = this.settings.weather === 'rain';
    const isSnow = this.settings.weather === 'snow';
    const weatherGrip = isSnow ? 0.62 : isRain ? 0.78 : 1.0;
    const baseGrip = (handbrake ? 1.8 : 7.8 * (1 - spec.driftFactor * 0.35)) * weatherGrip;
    const tcGripBoost = this.settings.tractionControl && !handbrake ? 1.25 : 1.0;
    const newLateralVel = lateralVel * Math.exp(-baseGrip * tcGripBoost * dt);

    // Yaw turning kinematics
    if (speedMag > 0.35) {
      const turnDir = newForwardVel >= -0.2 ? 1 : -1;
      const yawRate =
        this.steerAngle *
        (spec.handling * 0.38) *
        THREE.MathUtils.clamp(speedMag / 6.5, 0.25, 1.4) *
        (handbrake ? 1.38 : 1.0) *
        turnDir;
      this.carYaw += yawRate * dt;
    }

    // Reconstruct world velocity
    const nFwdX = Math.sin(this.carYaw);
    const nFwdZ = Math.cos(this.carYaw);
    const nRightX = Math.cos(this.carYaw);
    const nRightZ = -Math.sin(this.carYaw);

    this.velX = nFwdX * newForwardVel + nRightX * newLateralVel;
    this.velZ = nFwdZ * newForwardVel + nRightZ * newLateralVel;
    this.speedSigned = newForwardVel;

    // Move car & clamp world bounds (-540..540)
    const prevX = this.carPos.x;
    const prevZ = this.carPos.z;
    this.carPos.x = THREE.MathUtils.clamp(this.carPos.x + this.velX * dt, -540, 540);
    this.carPos.z = THREE.MathUtils.clamp(this.carPos.z + this.velZ * dt, -540, 540);

    // Collisions with buildings & traffic cars
    const carRadius = spec.width * 0.52;
    for (const box of this.world.colliders) {
      const closestX = THREE.MathUtils.clamp(this.carPos.x, box.minX, box.maxX);
      const closestZ = THREE.MathUtils.clamp(this.carPos.z, box.minZ, box.maxZ);
      const dx = this.carPos.x - closestX;
      const dz = this.carPos.z - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq < carRadius * carRadius) {
        const dist = Math.sqrt(distSq) || 0.001;
        const nx = dx / dist;
        const nz = dz / dist;
        this.carPos.x = closestX + nx * carRadius;
        this.carPos.z = closestZ + nz * carRadius;
        const impactSpeed = Math.abs(this.velX * nx + this.velZ * nz);
        if (impactSpeed > 4) {
          this.shakeIntensity = Math.min(0.6, impactSpeed * 0.02);
          this.audio.playImpact(impactSpeed / 25);
          const dmg = Math.min(18, impactSpeed * 0.45);
          this.health = Math.max(10, this.health - dmg);
          this.callbacks.onDirtyTick(0, dmg * 0.004);
        }
        this.velX *= -0.35;
        this.velZ *= -0.35;
      }
    }

    for (const t of this.world.traffic) {
      const dx = this.carPos.x - t.x;
      const dz = this.carPos.z - t.z;
      const minD = carRadius + 1.05;
      if (dx * dx + dz * dz < minD * minD) {
        const d = Math.hypot(dx, dz) || 0.01;
        const nx = dx / d;
        const nz = dz / d;
        this.carPos.x += nx * (minD - d);
        this.carPos.z += nz * (minD - d);
        if (speedMag > 5) {
          this.shakeIntensity = 0.35;
          this.audio.playImpact(0.6);
          this.health = Math.max(10, this.health - 4);
        }
        this.velX *= 0.4;
        this.velZ *= 0.4;
      }
    }

    // Surface height (multi-story parking ramp & deck!)
    const targetY = this.world.getSurfaceHeight(this.carPos.x, this.carPos.z);
    this.carPos.y = THREE.MathUtils.damp(this.carPos.y, targetY, 14, dt);

    // Distance & Dirt accumulation (desert/mountain adds dust)
    const movedMeters = Math.hypot(this.carPos.x - prevX, this.carPos.z - prevZ);
    this.totalDistAccum += movedMeters / 1000;
    if (this.totalDistAccum >= 0.1) {
      this.callbacks.onDistanceTick(this.totalDistAccum);
      this.totalDistAccum = 0;
    }
    if (Math.abs(this.carPos.z) > 220 && speedMag > 3) {
      this.callbacks.onDirtyTick(dt * 0.018, 0);
    }

    // Drift detection & scoring
    const slipRatio = speedMag > 5 ? Math.abs(newLateralVel) / speedMag : 0;
    const isDrifting = slipRatio > 0.22 && speedKmh > 25;
    if (isDrifting) {
      this.driftTimer = 1.6;
      const pts = Math.round(slipRatio * speedKmh * dt * 2.4);
      this.currentDriftCombo += pts;
      this.spawnTireSmoke(nFwdX, nFwdZ, nRightX, nRightZ);
    } else if (this.driftTimer > 0) {
      this.driftTimer -= dt;
      if (this.driftTimer <= 0 && this.currentDriftCombo > 0) {
        this.driftScore += this.currentDriftCombo;
        if (this.gameMode === 'free_roam' && this.currentDriftCombo >= 200) {
          const bonus = this.currentDriftCombo * 2500;
          this.callbacks.onModeReward(bonus, Math.round(this.currentDriftCombo / 10), false, false, this.driftScore);
        }
        this.currentDriftCombo = 0;
      }
    }

    // Engine RPM calculation
    const targetRpm =
      900 +
      THREE.MathUtils.clamp((speedKmh / (spec.maxSpeedKmh * engineMult)) * 6800, 0, 7200) +
      throttle * 850 +
      (handbrake && throttle > 0 ? 1500 : 0);
    this.rpm = THREE.MathUtils.damp(this.rpm, Math.min(8400, targetRpm), 8, dt);

    // Audio update
    this.audio.updateEngine(true, this.rpm, throttle, isDrifting ? slipRatio : 0, spec.soundProfile);

    // Update 3D car transform, wheels & suspension roll/pitch
    this.wheelSpinAngle += (newForwardVel / spec.wheelRadius) * dt;
    this.bodyPitch = THREE.MathUtils.damp(this.bodyPitch, -longAccel * 0.0038, 8, dt);
    this.bodyRoll = THREE.MathUtils.damp(this.bodyRoll, newLateralVel * 0.0085, 8, dt);

    if (this.builtCar) {
      this.builtCar.root.position.copy(this.carPos);
      this.builtCar.root.rotation.set(0, this.carYaw, 0);
      this.builtCar.bodyRig.rotation.set(this.bodyPitch, 0, this.bodyRoll);
      this.builtCar.wheelSpinGroups.forEach((wg) => {
        wg.rotation.x = this.wheelSpinAngle;
      });
      this.builtCar.updateAppearance(
        this.activeCust,
        this.headlightsOn,
        brake > 0.1 || handbrake,
        this.doorsFactor,
        this.hoodFactor,
        this.steerAngle
      );
    }

    // Update World (traffic, lights, wet asphalt) & Sun shadow follower
    this.world.updateWorld(dt, this.settings.timeOfDay === 'night', isRain);
    this.sunLight.position.set(this.carPos.x + 45, 75, this.carPos.z + 45);
    this.sunLight.target.position.copy(this.carPos);

    // Update Weather Particles & Smoke Particles
    this.updateParticles(dt, isSnow);

    // Check Facility Zones (Gas, Wash, Repair, Showroom)
    this.facilityCooldown = Math.max(0, this.facilityCooldown - dt);
    let nearbyFacility: LiveTelemetry['nearbyFacility'] = null;
    for (const f of this.world.facilities) {
      if (Math.hypot(this.carPos.x - f.x, this.carPos.z - f.z) < f.radius) {
        nearbyFacility = f.type;
        if (speedKmh < 12 && this.facilityCooldown <= 0) {
          this.facilityCooldown = 3.5;
          if (f.type === 'gas') this.refillFuel();
          if (f.type === 'repair') this.repairHealth();
          if (f.type === 'wash') this.audio.playChime();
          this.callbacks.onFacilityAction(f.type);
        }
      }
    }

    // Check Active Game Mode Progression
    this.updateGameMode(dt, speedKmh);

    // Update Driving Camera
    this.updateDrivingCamera(dt, speedKmh, nFwdX, nFwdZ);

    // Emit throttled Telemetry (~20Hz) to React HUD
    this.telemetryTimer += dt;
    if (this.telemetryTimer >= 0.05) {
      this.telemetryTimer = 0;
      this.callbacks.onTelemetry({
        speedKmh: Math.round(speedKmh),
        rpm: Math.round(this.rpm),
        gear: this.gear,
        fuel: Math.round(this.fuel),
        health: Math.round(this.health),
        dirt: Math.round(this.activeCust.dirtLevel * 100),
        driftScore: this.driftScore + this.currentDriftCombo,
        currentDriftCombo: this.currentDriftCombo,
        isDrifting,
        absActive,
        tcActive,
        headlightsOn: this.headlightsOn,
        doorsOpen: this.doorsOpen,
        hoodOpen: this.hoodOpen,
        cameraMode: this.cameraMode,
        posX: this.carPos.x,
        posZ: this.carPos.z,
        heading: this.carYaw,
        zoneName: this.world.getZoneName(this.carPos.x, this.carPos.z),
        nearbyFacility,
        modeStatus: {
          mode: this.gameMode,
          active: this.modeActive,
          title: this.modeTitle,
          objective: this.modeObjective,
          progress: this.modeProgress,
          target: this.modeTarget,
          timerSec: Math.max(0, Math.round(this.modeTimer)),
          finished: this.modeFinished,
          rewardEarned: this.modeReward,
        },
      });
    }
  }

  private spawnTireSmoke(fwdX: number, fwdZ: number, rightX: number, rightZ: number): void {
    const rearOffset = -this.activeCarSpec.wheelBase * 0.45;
    const halfW = this.activeCarSpec.width * 0.42;
    [-1, 1].forEach((side) => {
      const slot = this.smokeMeshes[this.smokeIndex % this.smokeMeshes.length];
      this.smokeIndex++;
      slot.life = 0.65;
      slot.mesh.visible = true;
      slot.mesh.position.set(
        this.carPos.x + fwdX * rearOffset + rightX * halfW * side,
        this.carPos.y + 0.18,
        this.carPos.z + fwdZ * rearOffset + rightZ * halfW * side
      );
      slot.mesh.scale.setScalar(0.6);
      slot.vx = (Math.random() - 0.5) * 1.4;
      slot.vy = 1.2 + Math.random() * 0.8;
      slot.vz = (Math.random() - 0.5) * 1.4;
    });
  }

  private updateParticles(dt: number, isSnow: boolean): void {
    // Update smoke
    for (const s of this.smokeMeshes) {
      if (s.life > 0) {
        s.life -= dt;
        s.mesh.position.x += s.vx * dt;
        s.mesh.position.y += s.vy * dt;
        s.mesh.position.z += s.vz * dt;
        s.mesh.scale.addScalar(dt * 1.8);
        const mat = s.mesh.material as THREE.MeshBasicMaterial;
        mat.opacity = Math.max(0, s.life * 0.55);
        if (s.life <= 0) s.mesh.visible = false;
      }
    }

    // Update weather
    if (this.weatherPoints.visible) {
      const fallSpeed = isSnow ? 4.5 : 24;
      const arr = this.weatherPositions;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i + 1] -= fallSpeed * dt;
        if (isSnow) arr[i] += Math.sin(performance.now() * 0.002 + i) * 1.2 * dt;
        if (arr[i + 1] < 0) {
          arr[i] = this.carPos.x + (Math.random() - 0.5) * 70;
          arr[i + 1] = this.carPos.y + 24;
          arr[i + 2] = this.carPos.z + (Math.random() - 0.5) * 70;
        }
      }
      this.weatherPoints.geometry.attributes.position.needsUpdate = true;
    }
  }

  private updateGameMode(dt: number, speedKmh: number): void {
    if (!this.modeActive || this.modeFinished) return;

    if (this.gameMode === 'street_race' || this.gameMode === 'drag') {
      this.modeTimer += dt;
      const cp = this.activeCheckpoints[this.modeProgress];
      if (cp && Math.hypot(this.carPos.x - cp[0], this.carPos.z - cp[1]) < 9.5) {
        this.audio.playChime();
        this.modeProgress++;
        if (this.modeProgress >= this.activeCheckpoints.length) {
          this.modeFinished = true;
          this.world.checkpointGroup.visible = false;
          const reward = this.gameMode === 'drag' ? 15_000_000 : 25_000_000;
          this.modeReward = reward;
          this.modeObjective = `تبریک! خط پایان در ${this.modeTimer.toFixed(1)} ثانیه`;
          this.callbacks.onModeReward(reward, 150, true, false, this.driftScore);
        } else {
          this.placeCheckpoint(this.activeCheckpoints[this.modeProgress]);
        }
      }
    } else if (this.gameMode === 'drift') {
      this.modeTimer -= dt;
      const total = this.driftScore + this.currentDriftCombo;
      this.modeProgress = Math.min(this.modeTarget, total);
      if (total >= this.modeTarget) {
        this.modeFinished = true;
        this.modeReward = 20_000_000;
        this.modeObjective = 'امتیاز دریفت تکمیل شد!';
        this.audio.playChime();
        this.callbacks.onModeReward(20_000_000, 140, true, false, total);
      } else if (this.modeTimer <= 0) {
        this.modeFinished = true;
        this.modeObjective = 'زمان به پایان رسید — دوباره تلاش کنید';
      }
    } else if (this.gameMode === 'time_trial') {
      this.modeTimer -= dt;
      const cp = this.activeCheckpoints[this.modeProgress];
      if (cp && Math.hypot(this.carPos.x - cp[0], this.carPos.z - cp[1]) < 9.5) {
        this.audio.playChime();
        this.modeProgress++;
        if (this.modeProgress >= this.activeCheckpoints.length) {
          this.modeFinished = true;
          this.world.checkpointGroup.visible = false;
          this.modeReward = 22_000_000;
          this.modeObjective = 'رکورد پیست با موفقیت ثبت شد!';
          this.callbacks.onModeReward(22_000_000, 160, true, false, this.driftScore);
        } else {
          this.placeCheckpoint(this.activeCheckpoints[this.modeProgress]);
        }
      } else if (this.modeTimer <= 0) {
        this.modeFinished = true;
        this.world.checkpointGroup.visible = false;
        this.modeObjective = 'زمان تمام شد! دوباره امتحان کنید';
      }
    } else if (this.gameMode === 'parking') {
      this.modeTimer += dt;
      const dist = Math.hypot(this.carPos.x - this.parkingTarget.x, this.carPos.z - this.parkingTarget.z);
      if (dist < 2.2 && speedKmh < 2.5) {
        this.parkingHoldTime += dt;
        this.modeObjective = `توقف در کادر... (${(1.5 - this.parkingHoldTime).toFixed(1)}s)`;
        if (this.parkingHoldTime >= 1.2) {
          this.modeFinished = true;
          this.modeProgress = 1;
          this.modeReward = 10_000_000;
          this.world.parkingZoneMesh.visible = false;
          this.audio.playChime();
          this.modeObjective = 'پارک دقیق و بی‌نقص انجام شد!';
          this.callbacks.onModeReward(10_000_000, 80, false, true, this.driftScore);
        }
      } else {
        this.parkingHoldTime = 0;
        this.modeObjective = 'خودرو را داخل کادر سبز پارکینگ متوقف کنید';
      }
    } else if (this.gameMode === 'career') {
      this.modeTimer += dt;
      const mission = CAREER_MISSIONS[this.careerIndex % CAREER_MISSIONS.length];
      const targetPt = this.careerStage === 'pickup' ? mission.pickup : mission.dropoff;
      if (Math.hypot(this.carPos.x - targetPt[0], this.carPos.z - targetPt[1]) < 8.5) {
        this.audio.playChime();
        if (this.careerStage === 'pickup') {
          this.careerStage = 'dropoff';
          this.modeProgress = 1;
          this.modeObjective = 'محموله/مسافر سوار شد — به مقصد برانید';
          this.placeCheckpoint(mission.dropoff);
        } else {
          this.modeFinished = true;
          this.modeProgress = 2;
          this.modeReward = mission.reward;
          this.careerIndex++;
          this.world.checkpointGroup.visible = false;
          this.modeObjective = 'مأموریت با موفقیت انجام شد!';
          this.callbacks.onModeReward(mission.reward, 120, false, true, this.driftScore);
        }
      }
    }
  }

  private updateDrivingCamera(dt: number, speedKmh: number, fwdX: number, fwdZ: number): void {
    this.shakeIntensity = THREE.MathUtils.damp(this.shakeIntensity, 0, 12, dt);
    const sx = (Math.random() - 0.5) * this.shakeIntensity;
    const sy = (Math.random() - 0.5) * this.shakeIntensity;

    const targetFov =
      this.cameraMode === 'cockpit'
        ? 64
        : 52 + THREE.MathUtils.clamp((speedKmh / 300) * 18, 0, 18);
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 6, dt);
    this.camera.updateProjectionMatrix();

    if (this.cameraMode === 'cockpit' && this.builtCar) {
      this.builtCar.cockpitAnchor.getWorldPosition(_v1);
      _camLookAt.set(
        _v1.x + fwdX * 18,
        _v1.y - 0.15,
        _v1.z + fwdZ * 18
      );
      this.camera.position.copy(_v1);
      this.camera.lookAt(_camLookAt);
      return;
    }

    if (this.cameraMode === 'hood' && this.builtCar) {
      this.builtCar.hoodCamAnchor.getWorldPosition(_v1);
      _camLookAt.set(_v1.x + fwdX * 22, _v1.y - 0.1, _v1.z + fwdZ * 22);
      this.camera.position.copy(_v1);
      this.camera.lookAt(_camLookAt);
      return;
    }

    const dist = this.cameraMode === 'far' ? 8.8 : 5.8;
    const height = this.cameraMode === 'far' ? 3.5 : 2.35;
    _camTargetPos.set(
      this.carPos.x - fwdX * dist + sx,
      this.carPos.y + height + sy,
      this.carPos.z - fwdZ * dist
    );

    const lambda = 9.5;
    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camTargetPos.x, lambda, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camTargetPos.y, lambda, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camTargetPos.z, lambda, dt);

    _camLookAt.set(
      this.carPos.x + fwdX * 5.0,
      this.carPos.y + 1.05,
      this.carPos.z + fwdZ * 5.0
    );
    this.camera.lookAt(_camLookAt);
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onWindowBlur);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);

    this.audio.dispose();
    this.orbitControls.dispose();
    this.builtCar?.dispose();
    this.world.dispose();
    this.textures.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
