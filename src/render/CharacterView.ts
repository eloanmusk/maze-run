import {
  BoxGeometry,
  CapsuleGeometry,
  CircleGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  SphereGeometry,
  type BufferGeometry,
  type Material,
} from 'three';
import { PLAYER } from '../config/constants';
import type { Game } from '../game/Game';
import { angleDelta, clamp, damp, lerp } from '../utils/math';
import { COLORS } from './palette';

interface Limb {
  upper: Group;
  lower: Group;
}

/**
 * A stylised runner built from primitives, animated procedurally: walk and run
 * cycles blend by speed, with a jump pose, idle breathing, forward lean and a
 * lean into turns. Facing +z at rotation 0.
 */
export class CharacterView extends Group {
  private readonly hips = new Group();
  private readonly chest = new Group();
  private readonly arms: [Limb, Limb];
  private readonly legs: [Limb, Limb];
  private readonly geometries: BufferGeometry[] = [];
  private readonly materials: Material[] = [];
  private move = 0;
  private run = 0;
  private air = 0;
  private roll = 0;
  private lastFacing = 0;

  constructor() {
    super();
    this.name = 'character';
    const suit = this.material(new MeshStandardMaterial({ color: COLORS.characterSuit, roughness: 0.65 }));
    const trim = this.material(new MeshStandardMaterial({ color: COLORS.characterTrim, roughness: 0.5 }));
    const pack = this.material(new MeshStandardMaterial({ color: COLORS.characterPack, roughness: 0.8 }));
    const accent = this.material(new MeshStandardMaterial({ color: COLORS.exit, roughness: 0.5 }));

    this.hips.position.y = 0.92;
    this.add(this.hips);
    this.hips.add(this.chest);

    const torso = this.mesh(new CapsuleGeometry(0.19, 0.3, 6, 12), suit);
    torso.position.y = 0.3;
    torso.scale.set(1.15, 1, 0.8);
    this.chest.add(torso);

    const belt = this.mesh(new BoxGeometry(0.4, 0.05, 0.28), pack);
    belt.position.y = 0.06;
    this.chest.add(belt);

    const backpack = this.mesh(new BoxGeometry(0.3, 0.34, 0.14), pack);
    backpack.position.set(0, 0.34, -0.19);
    this.chest.add(backpack);
    const packStrip = this.mesh(new BoxGeometry(0.31, 0.05, 0.15), accent);
    packStrip.position.set(0, 0.42, -0.19);
    this.chest.add(packStrip);

    const head = this.mesh(new SphereGeometry(0.15, 20, 14), trim);
    head.position.y = 0.72;
    this.chest.add(head);
    const visor = this.mesh(new BoxGeometry(0.2, 0.055, 0.06), suit);
    visor.position.set(0, 0.74, 0.125);
    this.chest.add(visor);

    this.arms = [
      this.limb(this.chest, -0.25, 0.52, 0.055, 0.22, 0.05, 0.2, suit, trim, false),
      this.limb(this.chest, 0.25, 0.52, 0.055, 0.22, 0.05, 0.2, suit, trim, false),
    ];
    this.legs = [
      this.limb(this.hips, -0.1, -0.02, 0.075, 0.28, 0.065, 0.28, suit, trim, true),
      this.limb(this.hips, 0.1, -0.02, 0.075, 0.28, 0.065, 0.28, suit, trim, true),
    ];

    const blob = new Mesh(
      this.geometry(new CircleGeometry(0.42, 24)),
      this.material(
        new MeshBasicMaterial({ color: '#5a3c08', transparent: true, opacity: 0.22, depthWrite: false }),
      ),
    );
    blob.rotation.x = -Math.PI / 2;
    blob.position.y = 0.01;
    this.add(blob);
  }

  update(game: Game, dt: number, time: number): void {
    const p = game.player;
    this.position.set(game.renderX, game.renderY, game.renderZ);
    const facing = p.prevFacing + angleDelta(p.prevFacing, p.facing) * game.alpha;
    this.rotation.y = facing;

    const speed = p.horizontalSpeed;
    this.move = damp(this.move, clamp(speed / 1.2, 0, 1), 10, dt);
    this.run = damp(
      this.run,
      clamp((speed - PLAYER.walkSpeed) / (PLAYER.sprintSpeed - PLAYER.walkSpeed), 0, 1),
      6,
      dt,
    );
    this.air = damp(this.air, p.grounded ? 0 : 1, 14, dt);

    // Lean into turns, scaled by how fast we are turning.
    const turnRate = dt > 0 ? angleDelta(this.lastFacing, facing) / dt : 0;
    this.lastFacing = facing;
    this.roll = damp(this.roll, clamp(-turnRate * 0.05, -0.22, 0.22) * this.move, 8, dt);

    const phase = p.gait;
    const s = Math.sin(phase);
    const c = Math.cos(phase);
    const legAmp = lerp(0.5, 0.9, this.run) * this.move;
    const armAmp = lerp(0.4, 0.85, this.run) * this.move;
    const [leftLeg, rightLeg] = this.legs;
    const [leftArm, rightArm] = this.arms;

    // Legs: thighs swing (negative x = forward); knees bend during the swing.
    leftLeg.upper.rotation.x = lerp(-s * legAmp, -0.55, this.air);
    rightLeg.upper.rotation.x = lerp(s * legAmp, 0.25, this.air);
    leftLeg.lower.rotation.x = lerp(0.08 + Math.max(0, c) * legAmp * 1.3, 1.0, this.air);
    rightLeg.lower.rotation.x = lerp(0.08 + Math.max(0, -c) * legAmp * 1.3, 0.45, this.air);

    // Arms counter-swing; elbows bend more when running.
    const elbow = -(0.2 + this.run * 0.95) * this.move - 0.12;
    leftArm.upper.rotation.x = lerp(s * armAmp, -0.9, this.air);
    rightArm.upper.rotation.x = lerp(-s * armAmp, -0.9, this.air);
    leftArm.upper.rotation.z = lerp(-0.08, -0.45, this.air);
    rightArm.upper.rotation.z = lerp(0.08, 0.45, this.air);
    leftArm.lower.rotation.x = rightArm.lower.rotation.x = lerp(elbow, -0.5, this.air);

    // Body: bob with each step, lean forward with speed, breathe when idle.
    const bob = (Math.abs(c) - 0.6) * 0.06 * this.move * (1 + this.run * 0.6);
    this.hips.position.y = 0.92 + bob * (1 - this.air);
    this.chest.rotation.x = (0.05 + 0.18 * this.run) * this.move + this.air * 0.1;
    this.chest.rotation.z = this.roll;
    this.chest.rotation.y = -s * 0.08 * this.move;
    this.chest.scale.y = 1 + Math.sin(time * 2.1) * 0.012 * (1 - this.move);
  }

  destroy(): void {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
  }

  private geometry<T extends BufferGeometry>(g: T): T {
    this.geometries.push(g);
    return g;
  }

  private material<T extends Material>(m: T): T {
    this.materials.push(m);
    return m;
  }

  private mesh(geometry: BufferGeometry, material: Material): Mesh {
    const mesh = new Mesh(this.geometry(geometry), material);
    mesh.castShadow = true;
    return mesh;
  }

  /** Two-segment limb hanging down from a joint, with an end cap (hand or foot). */
  private limb(
    parent: Group,
    x: number,
    y: number,
    upperRadius: number,
    upperLength: number,
    lowerRadius: number,
    lowerLength: number,
    material: Material,
    endMaterial: Material,
    isLeg: boolean,
  ): Limb {
    const upper = new Group();
    upper.position.set(x, y, 0);
    parent.add(upper);
    const upperMesh = this.mesh(new CapsuleGeometry(upperRadius, upperLength, 4, 10), material);
    const upperSpan = upperLength + upperRadius * 2;
    upperMesh.position.y = -upperSpan / 2;
    upper.add(upperMesh);

    const lower = new Group();
    lower.position.y = -upperSpan + upperRadius * 0.5;
    upper.add(lower);
    const lowerMesh = this.mesh(new CapsuleGeometry(lowerRadius, lowerLength, 4, 10), material);
    const lowerSpan = lowerLength + lowerRadius * 2;
    lowerMesh.position.y = -lowerSpan / 2;
    lower.add(lowerMesh);

    const end = isLeg
      ? this.mesh(new BoxGeometry(0.11, 0.07, 0.25), endMaterial)
      : this.mesh(new SphereGeometry(0.055, 10, 8), endMaterial);
    end.position.set(0, -lowerSpan + (isLeg ? 0.02 : 0), isLeg ? 0.05 : 0);
    lower.add(end);
    return { upper, lower };
  }
}
