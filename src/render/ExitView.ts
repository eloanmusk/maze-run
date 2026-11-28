import {
  AdditiveBlending,
  BoxGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  ShaderMaterial,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  type Texture,
} from 'three';
import { CELL_SIZE, EXIT, OUTER_WALL_HEIGHT, POST_SIZE, WALL_THICKNESS } from '../config/constants';
import type { Level } from '../world/Level';
import { COLORS } from './palette';
import { createGlowTexture } from './textures';

/**
 * The exit: an orange gate in the outer wall, a glowing portal at the back of
 * the alcove and a tall light beacon visible from across the maze. The beacon
 * ignores fog so it stays readable at any distance.
 */
export class ExitView extends Group {
  private readonly beamMaterial: ShaderMaterial;
  private readonly portalMaterial: MeshBasicMaterial;
  private readonly orb: Mesh;
  private readonly halo: Sprite;
  private readonly glow: Texture;
  private readonly orbHeight: number;

  constructor(level: Level) {
    super();
    this.name = 'exit';
    const gate = level.exit;
    const beaconHeight = level.start.beaconHeight;
    const angle = Math.atan2(gate.tanX, gate.tanZ);

    const gateMaterial = new MeshStandardMaterial({
      color: COLORS.exit,
      roughness: 0.45,
      emissive: new Color(COLORS.exit),
      emissiveIntensity: 0.18,
    });

    // Pillars wrap the wall posts on either side of the opening.
    const pillarGeometry = new BoxGeometry(POST_SIZE + 0.24, EXIT.gateHeight, POST_SIZE + 0.24);
    for (const sign of [-1, 1]) {
      const pillar = new Mesh(pillarGeometry, gateMaterial);
      pillar.position.set(
        gate.openingX + gate.tanX * sign * (CELL_SIZE / 2),
        EXIT.gateHeight / 2,
        gate.openingZ + gate.tanZ * sign * (CELL_SIZE / 2),
      );
      pillar.castShadow = true;
      this.add(pillar);
    }
    const lintel = new Mesh(new BoxGeometry(CELL_SIZE + POST_SIZE + 0.4, 0.6, 0.9), gateMaterial);
    lintel.position.set(gate.openingX, EXIT.gateHeight - 0.3, gate.openingZ);
    lintel.rotation.y = angle;
    lintel.castShadow = true;
    this.add(lintel);

    // Glowing portal on the inside of the alcove's back wall.
    this.portalMaterial = new MeshBasicMaterial({
      color: COLORS.beacon,
      transparent: true,
      opacity: 0.85,
      side: DoubleSide,
    });
    const portal = new Mesh(
      new PlaneGeometry(CELL_SIZE - POST_SIZE - 0.2, OUTER_WALL_HEIGHT - 0.4),
      this.portalMaterial,
    );
    const back = EXIT.alcoveDepth - WALL_THICKNESS / 2 - 0.02;
    portal.position.set(
      gate.openingX + gate.outX * back,
      (OUTER_WALL_HEIGHT - 0.4) / 2,
      gate.openingZ + gate.outZ * back,
    );
    portal.rotation.y = angle;
    this.add(portal);

    const alcoveFloor = new Mesh(
      new PlaneGeometry(CELL_SIZE - POST_SIZE, EXIT.alcoveDepth),
      new MeshStandardMaterial({
        color: '#f39a5c',
        roughness: 0.8,
        emissive: new Color('#a03a10'),
        emissiveIntensity: 0.25,
      }),
    );
    alcoveFloor.rotation.x = -Math.PI / 2;
    alcoveFloor.rotation.z = angle;
    alcoveFloor.position.set(gate.beaconX, 0.01, gate.beaconZ);
    alcoveFloor.receiveShadow = true;
    this.add(alcoveFloor);

    // Light beam: additive, fades with height, with slow rising bands.
    const beamHeight = beaconHeight - EXIT.gateHeight;
    this.beamMaterial = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      side: DoubleSide,
      fog: false,
      uniforms: { uColor: { value: new Color(COLORS.beacon) }, uTime: { value: 0 } },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vNormalW;
        varying vec3 vViewDir;
        void main() {
          vUv = uv;
          vec4 world = modelMatrix * vec4(position, 1.0);
          vNormalW = normalize(mat3(modelMatrix) * normal);
          vViewDir = normalize(cameraPosition - world.xyz);
          gl_Position = projectionMatrix * viewMatrix * world;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uTime;
        varying vec2 vUv;
        varying vec3 vNormalW;
        varying vec3 vViewDir;
        void main() {
          float facing = abs(dot(normalize(vNormalW), normalize(vViewDir)));
          float core = pow(facing, 1.5);
          float fade = pow(1.0 - vUv.y, 0.6);
          float bands = 0.8 + 0.2 * sin(vUv.y * 40.0 - uTime * 2.5);
          float alpha = fade * (0.18 + 0.6 * core) * bands;
          gl_FragColor = vec4(uColor * (0.9 + core), alpha);
        }
      `,
    });
    const beam = new Mesh(new CylinderGeometry(0.7, 1.0, beamHeight, 24, 1, true), this.beamMaterial);
    beam.position.set(gate.beaconX, EXIT.gateHeight + beamHeight / 2, gate.beaconZ);
    beam.renderOrder = 2;
    this.add(beam);

    const core = new Mesh(
      new CylinderGeometry(0.16, 0.22, beamHeight, 8, 1, true),
      new MeshBasicMaterial({ color: COLORS.beaconCore, fog: false, transparent: true, opacity: 0.9 }),
    );
    core.position.copy(beam.position);
    this.add(core);

    this.orbHeight = beaconHeight;
    this.orb = new Mesh(
      new SphereGeometry(1.1, 24, 16),
      new MeshBasicMaterial({ color: '#ffb27a', fog: false }),
    );
    this.orb.position.set(gate.beaconX, beaconHeight, gate.beaconZ);
    this.add(this.orb);

    this.glow = createGlowTexture();
    this.halo = new Sprite(
      new SpriteMaterial({
        map: this.glow,
        color: COLORS.beacon,
        blending: AdditiveBlending,
        depthWrite: false,
        fog: false,
      }),
    );
    this.halo.scale.setScalar(9);
    this.halo.position.copy(this.orb.position);
    this.add(this.halo);
  }

  update(time: number): void {
    this.beamMaterial.uniforms.uTime!.value = time;
    const pulse = 0.5 + 0.5 * Math.sin(time * 2.2);
    this.portalMaterial.opacity = 0.7 + 0.2 * pulse;
    this.halo.scale.setScalar(8 + pulse * 2.5);
    this.orb.position.y = this.orbHeight + Math.sin(time * 1.3) * 0.3;
    this.halo.position.y = this.orb.position.y;
  }

  destroy(): void {
    const seen = new Set<object>();
    this.traverse((object) => {
      if (!(object instanceof Mesh) && !(object instanceof Sprite)) return;
      for (const item of [object.geometry, object.material]) {
        if (seen.has(item)) continue;
        seen.add(item);
        (item as { dispose(): void }).dispose();
      }
    });
    this.glow.dispose();
  }
}
