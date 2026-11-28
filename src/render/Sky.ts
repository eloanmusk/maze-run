import { BackSide, Color, Mesh, ShaderMaterial, SphereGeometry } from 'three';
import { COLORS } from './palette';

/** Gradient sky dome: one draw call, follows the camera so it never clips. */
export class Sky extends Mesh<SphereGeometry, ShaderMaterial> {
  constructor() {
    super(
      new SphereGeometry(500, 32, 16),
      new ShaderMaterial({
        side: BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          topColor: { value: new Color(COLORS.skyTop) },
          horizonColor: { value: new Color(COLORS.skyHorizon) },
        },
        vertexShader: /* glsl */ `
          varying float vHeight;
          void main() {
            vHeight = normalize(position).y;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 topColor;
          uniform vec3 horizonColor;
          varying float vHeight;
          void main() {
            float t = pow(clamp(vHeight, 0.0, 1.0), 0.55);
            gl_FragColor = vec4(mix(horizonColor, topColor, t), 1.0);
            #include <colorspace_fragment>
          }
        `,
      }),
    );
    this.frustumCulled = false;
    this.renderOrder = -1;
  }
}
