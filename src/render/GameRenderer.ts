import {
  ACESFilmicToneMapping,
  Color,
  DirectionalLight,
  Fog,
  HemisphereLight,
  PCFShadowMap,
  PerspectiveCamera,
  SRGBColorSpace,
  Scene,
  WebGLRenderer,
} from 'three';
import type { Quality } from '../app/stores';
import { CAMERA, CELL_SIZE } from '../config/constants';
import type { Game } from '../game/Game';
import type { Level } from '../world/Level';
import { CharacterView } from './CharacterView';
import { ExitView } from './ExitView';
import { LandmarkView } from './LandmarkView';
import { MazeView } from './MazeView';
import { COLORS } from './palette';
import { PathMemoryView } from './PathMemoryView';
import { Sky } from './Sky';

const SUN_OFFSET = { x: 26, y: 46, z: 18 };
const SHADOW_EXTENT = 22;

const QUALITY: Readonly<Record<Quality, { pixelRatio: number; shadows: boolean; shadowMap: number }>> = {
  high: { pixelRatio: 2, shadows: true, shadowMap: 2048 },
  medium: { pixelRatio: 1.5, shadows: true, shadowMap: 1024 },
  low: { pixelRatio: 1, shadows: false, shadowMap: 512 },
};

/**
 * Owns the WebGL renderer and the scene graph. It reads the Game each frame
 * and never changes it.
 */
export class GameRenderer {
  readonly camera = new PerspectiveCamera(CAMERA.fov, 1, CAMERA.near, CAMERA.far);
  private readonly webgl: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly sun = new DirectionalLight(COLORS.sun, 2.3);
  private readonly sky = new Sky();
  private readonly character = new CharacterView();
  private maze: MazeView | null = null;
  private landmarks: LandmarkView | null = null;
  private exit: ExitView | null = null;
  private memory: PathMemoryView | null = null;
  private quality: Quality = 'high';

  constructor(canvas: HTMLCanvasElement) {
    this.webgl = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.webgl.outputColorSpace = SRGBColorSpace;
    this.webgl.toneMapping = ACESFilmicToneMapping;
    this.webgl.toneMappingExposure = 1.05;
    this.webgl.shadowMap.type = PCFShadowMap;

    this.scene.background = new Color(COLORS.skyHorizon);
    this.scene.fog = new Fog(COLORS.fog, 35, 190);
    this.scene.add(new HemisphereLight(COLORS.hemiSky, COLORS.hemiGround, 1.15));

    const shadow = this.sun.shadow;
    shadow.camera.left = shadow.camera.bottom = -SHADOW_EXTENT;
    shadow.camera.right = shadow.camera.top = SHADOW_EXTENT;
    shadow.camera.near = 1;
    shadow.camera.far = 140;
    shadow.bias = -0.0004;
    shadow.normalBias = 0.03;
    this.scene.add(this.sun, this.sun.target, this.sky, this.character);
  }

  setQuality(quality: Quality): void {
    this.quality = quality;
    const q = QUALITY[quality];
    this.webgl.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.pixelRatio));
    this.webgl.shadowMap.enabled = q.shadows;
    this.sun.castShadow = q.shadows;
    if (this.sun.shadow.mapSize.x !== q.shadowMap) {
      this.sun.shadow.mapSize.set(q.shadowMap, q.shadowMap);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
    // Materials compile differently with and without shadows.
    this.scene.traverse((object) => {
      const material = (object as { material?: { needsUpdate: boolean } }).material;
      if (material) material.needsUpdate = true;
    });
    const { width, height } = this.webgl.domElement.getBoundingClientRect();
    if (width > 0) this.resize(width, height);
  }

  setFov(fov: number): void {
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();
  }

  resize(width: number, height: number): void {
    this.webgl.setPixelRatio(Math.min(window.devicePixelRatio || 1, QUALITY[this.quality].pixelRatio));
    this.webgl.setSize(width, height, false);
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
  }

  setLevel(level: Level): void {
    this.clearLevel();
    this.maze = new MazeView(level);
    this.landmarks = new LandmarkView(level);
    this.exit = new ExitView(level);
    this.memory = new PathMemoryView(level);
    this.scene.add(this.maze, this.landmarks, this.exit, this.memory);
    this.sky.position.set((level.maze.width * CELL_SIZE) / 2, 0, (level.maze.height * CELL_SIZE) / 2);
  }

  render(game: Game, dt: number, time: number): void {
    const cam = game.camera;
    this.camera.position.set(cam.position.x, cam.position.y, cam.position.z);
    this.camera.lookAt(cam.target.x, cam.target.y, cam.target.z);

    this.character.update(game, dt, time);
    this.memory?.sync(game.memory);
    this.landmarks?.update(time);
    this.exit?.update(time);

    // The sun's shadow frustum follows the player: crisp shadows where they matter.
    const x = this.character.position.x;
    const z = this.character.position.z;
    this.sun.position.set(x + SUN_OFFSET.x, SUN_OFFSET.y, z + SUN_OFFSET.z);
    this.sun.target.position.set(x, 0, z);
    this.sky.position.x = this.camera.position.x;
    this.sky.position.z = this.camera.position.z;

    this.webgl.render(this.scene, this.camera);
  }

  private clearLevel(): void {
    for (const view of [this.maze, this.landmarks, this.exit, this.memory]) {
      if (!view) continue;
      this.scene.remove(view);
      view.destroy();
    }
    this.maze = this.landmarks = this.exit = this.memory = null;
  }
}
