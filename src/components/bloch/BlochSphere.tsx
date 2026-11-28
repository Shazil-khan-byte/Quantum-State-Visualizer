import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { BlochCoordinates, QuantumStateVector } from '../../types/quantum';
import { Compass, Move, Rotate3d, Crosshair } from 'lucide-react';

export interface BlochSphereProps {
  blochCoords: BlochCoordinates;
  stateVector: QuantumStateVector;
  isAnimating?: boolean;
  trajectory?: BlochCoordinates[];
  showTrajectory?: boolean;
  onToggleTrajectory?: () => void;
}

const SPHERE_RADIUS = 2.0;
const DEFAULT_CAMERA_POS = new THREE.Vector3(4.2, 3.4, 4.7);
const DEFAULT_TARGET = new THREE.Vector3(0, 0, 0);

// Pre-allocated scratch vectors for zero-GC pan clamping inside the render loop
const _camRight = new THREE.Vector3();
const _camUp = new THREE.Vector3();
const _camForward = new THREE.Vector3();
const _clampedTarget = new THREE.Vector3();
const _panDelta = new THREE.Vector3();

// Helper to map Quantum (x, y, z) [where z is UP, x is forward/right, y is depth]
// to Three.js coordinates (X, Y, Z) preserving a right-handed coordinate system:
// Physics +Z (UP) maps to Three.js +Y
// Physics +X maps to Three.js +X
// Physics +Y maps to Three.js -Z
function quantumToThree(x: number, y: number, z: number, r: number = SPHERE_RADIUS): THREE.Vector3 {
  return new THREE.Vector3(x * r, z * r, -y * r);
}

/**
 * Spherical Linear Interpolation (SLERP / Great Circle Arc) on the Bloch sphere surface.
 * 
 * Physics Rationale:
 * Unitary quantum gates U in SU(2) act as SO(3) rotations on the Bloch sphere.
 * Pure quantum states (|psi| = 1) reside exclusively on the surface of the sphere (radius = 1).
 * Standard linear interpolation cuts straight through the interior mixed-state volume.
 * SLERP follows the geodesic (Great Circle) on S^2, maintaining exact unit radius:
 * 
 *   v(t) = [sin((1 - t) * Omega) / sin(Omega)] * u1 + [sin(t * Omega) / sin(Omega)] * u2
 *   where Omega = arccos(u1 . u2)
 */
function interpolateGreatCircleArc(
  p1: THREE.Vector3,
  p2: THREE.Vector3,
  numSegments = 36,
  radius = SPHERE_RADIUS * 1.008
): THREE.Vector3[] {
  const points: THREE.Vector3[] = [];
  const u1 = p1.clone().normalize();
  const u2 = p2.clone().normalize();

  const dot = Math.max(-1, Math.min(1, u1.dot(u2)));
  const omega = Math.acos(dot);

  // If points are virtually identical (no rotation or identity gate)
  if (omega < 1e-4) {
    points.push(u1.clone().multiplyScalar(radius));
    points.push(u2.clone().multiplyScalar(radius));
    return points;
  }

  // If points are antipodal (e.g. |0> to |1> via X or Y gate, omega approx pi)
  if (Math.PI - omega < 1e-4) {
    // Select an orthogonal vector to define a valid geodesic plane
    const orthogonal = Math.abs(u1.x) < 0.8
      ? new THREE.Vector3(1, 0, 0)
      : new THREE.Vector3(0, 0, 1);
    const rotAxis = new THREE.Vector3().crossVectors(u1, orthogonal).normalize();

    for (let i = 0; i <= numSegments; i++) {
      const t = i / numSegments;
      const angle = t * Math.PI;
      const pt = u1.clone().applyAxisAngle(rotAxis, angle).normalize().multiplyScalar(radius);
      points.push(pt);
    }
    return points;
  }

  // Standard Great Circle SLERP
  const sinOmega = Math.sin(omega);
  for (let i = 0; i <= numSegments; i++) {
    const t = i / numSegments;
    const factor1 = Math.sin((1 - t) * omega) / sinOmega;
    const factor2 = Math.sin(t * omega) / sinOmega;

    const pt = new THREE.Vector3()
      .addScaledVector(u1, factor1)
      .addScaledVector(u2, factor2)
      .normalize()
      .multiplyScalar(radius);

    points.push(pt);
  }

  return points;
}

// Procedural Sprite Label generator using Canvas 2D
function createLabelSprite(
  text: string,
  subtext?: string,
  color: string = '#e2e8f0',
  bgColor: string = 'rgba(15, 23, 42, 0.75)'
): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Rounded pill background
  ctx.fillStyle = bgColor;
  ctx.strokeStyle = color;
  ctx.lineWidth = 4;
  const radius = 24;
  const x = 16, y = 16, w = 224, h = 96;
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Text
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 44px "Fira Code", monospace';
  ctx.fillText(text, 128, subtext ? 50 : 64);

  if (subtext) {
    ctx.font = '22px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(subtext, 128, 86);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: false,
  });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(0.9, 0.45, 1);
  return sprite;
}

export const BlochSphere: React.FC<BlochSphereProps> = ({
  blochCoords,
  isAnimating = false,
  trajectory = [],
  showTrajectory = true,
  onToggleTrajectory,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const trajectoryGroupRef = useRef<THREE.Group | null>(null);
  const resettingCameraRef = useRef<boolean>(false);

  const [internalShowTrajectory, setInternalShowTrajectory] = useState<boolean>(true);
  const [interactionMode, setInteractionMode] = useState<'rotate' | 'pan'>('rotate');
  const isTrajectoryActive = showTrajectory !== undefined ? showTrajectory : internalShowTrajectory;

  const currentVecRef = useRef<THREE.Vector3>(
    quantumToThree(blochCoords.x, blochCoords.y, blochCoords.z)
  );
  const targetVecRef = useRef<THREE.Vector3>(
    quantumToThree(blochCoords.x, blochCoords.y, blochCoords.z)
  );

  const handleToggleTrajectory = () => {
    if (onToggleTrajectory) {
      onToggleTrajectory();
    } else {
      setInternalShowTrajectory((prev) => !prev);
    }
  };

  const handleRecenter = () => {
    resettingCameraRef.current = true;
  };

  // Keep target vector updated when props change
  useEffect(() => {
    targetVecRef.current = quantumToThree(blochCoords.x, blochCoords.y, blochCoords.z);
  }, [blochCoords.x, blochCoords.y, blochCoords.z]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // Detect software WebGL
    const isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    // Scene setup
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x070b14);

    const width = container.clientWidth || 500;
    const height = container.clientHeight || 460;

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
    camera.position.copy(DEFAULT_CAMERA_POS);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;
    renderer.domElement.style.display = 'block';

    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.05;
    controls.enableRotate = true;
    controls.enableZoom = true;
    controls.enablePan = true;
    controls.screenSpacePanning = true;
    controls.panSpeed = 0.9;
    controls.minDistance = 2.8;
    controls.maxDistance = 12;
    controls.target.copy(DEFAULT_TARGET);
    controls.mouseButtons = {
      LEFT: THREE.MOUSE.ROTATE,
      MIDDLE: THREE.MOUSE.DOLLY,
      RIGHT: THREE.MOUSE.PAN,
    };
    controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_PAN,
    };
    controlsRef.current = controls;

    // Cancel smooth recenter immediately if user interacts manually
    const handleControlStart = () => {
      resettingCameraRef.current = false;
    };
    controls.addEventListener('start', handleControlStart);

    // Lighting
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.85);
    scene.add(ambientLight);

    const dirLight1 = new THREE.DirectionalLight(0x38bdf8, 1.2);
    dirLight1.position.set(5, 8, 5);
    scene.add(dirLight1);

    const dirLight2 = new THREE.DirectionalLight(0xa855f7, 0.8);
    dirLight2.position.set(-5, -4, -5);
    scene.add(dirLight2);

    // Root visualization group
    const blochGroup = new THREE.Group();
    scene.add(blochGroup);

    // Trajectory group for state rotation paths along sphere surface
    const trajectoryGroup = new THREE.Group();
    blochGroup.add(trajectoryGroup);
    trajectoryGroupRef.current = trajectoryGroup;

    // 1. Semi-transparent glass sphere
    const sphereGeo = new THREE.SphereGeometry(SPHERE_RADIUS, 48, 48);
    const sphereMat = new THREE.MeshPhysicalMaterial({
      color: 0x0f2042,
      transparent: true,
      opacity: 0.28,
      roughness: 0.2,
      metalness: 0.1,
      clearcoat: 0.3,
      depthWrite: false,
    });
    const glassSphere = new THREE.Mesh(sphereGeo, sphereMat);
    blochGroup.add(glassSphere);

    // 2. Wireframe / Lat-Long Grid Rings
    const wireframeMat = new THREE.LineBasicMaterial({
      color: 0x1e293b,
      transparent: true,
      opacity: 0.45,
    });
    const wireframeSphere = new THREE.LineSegments(
      new THREE.WireframeGeometry(new THREE.SphereGeometry(SPHERE_RADIUS, 18, 12)),
      wireframeMat
    );
    blochGroup.add(wireframeSphere);

    // 3. Equator Ring (XY Plane in Quantum = XZ Plane in Three.js)
    const equatorRadius = SPHERE_RADIUS;
    const equatorCurve = new THREE.EllipseCurve(
      0, 0,
      equatorRadius, equatorRadius,
      0, 2 * Math.PI,
      false, 0
    );
    const equatorPoints = equatorCurve.getPoints(100);
    const equatorGeo = new THREE.BufferGeometry().setFromPoints(
      equatorPoints.map((p) => new THREE.Vector3(p.x, 0, p.y))
    );
    const equatorMat = new THREE.LineBasicMaterial({
      color: 0x06b6d4,
      linewidth: 2,
      transparent: true,
      opacity: 0.8,
    });
    const equatorLine = new THREE.LineLoop(equatorGeo, equatorMat);
    blochGroup.add(equatorLine);

    // 4. Meridian Circles (XZ plane and YZ plane)
    const meridian1Geo = new THREE.BufferGeometry().setFromPoints(
      equatorPoints.map((p) => new THREE.Vector3(p.x, p.y, 0))
    );
    const meridianMat = new THREE.LineBasicMaterial({
      color: 0x334155,
      transparent: true,
      opacity: 0.6,
    });
    const meridian1 = new THREE.LineLoop(meridian1Geo, meridianMat);
    blochGroup.add(meridian1);

    const meridian2Geo = new THREE.BufferGeometry().setFromPoints(
      equatorPoints.map((p) => new THREE.Vector3(0, p.y, p.x))
    );
    const meridian2 = new THREE.LineLoop(meridian2Geo, meridianMat);
    blochGroup.add(meridian2);

    // 5. Axes with Arrow Heads
    const axisLength = SPHERE_RADIUS * 1.35;
    const axisGroup = new THREE.Group();
    blochGroup.add(axisGroup);

    // Z-Axis (Vertical in Three.js, Violet/Cyan)
    const zAxisGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, -axisLength, 0),
      new THREE.Vector3(0, axisLength, 0),
    ]);
    const zAxisMat = new THREE.LineBasicMaterial({ color: 0x8b5cf6, linewidth: 2 });
    axisGroup.add(new THREE.Line(zAxisGeo, zAxisMat));

    // X-Axis (Horizontal Three.js X, Rose/Red)
    const xAxisGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-axisLength, 0, 0),
      new THREE.Vector3(axisLength, 0, 0),
    ]);
    const xAxisMat = new THREE.LineBasicMaterial({ color: 0xf43f5e, linewidth: 2 });
    axisGroup.add(new THREE.Line(xAxisGeo, xAxisMat));

    // Y-Axis (Depth Three.js -Z, Emerald/Green)
    const yAxisGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, -axisLength),
      new THREE.Vector3(0, 0, axisLength),
    ]);
    const yAxisMat = new THREE.LineBasicMaterial({ color: 0x10b981, linewidth: 2 });
    axisGroup.add(new THREE.Line(yAxisGeo, yAxisMat));

    // Axis Arrow Cones
    const coneGeo = new THREE.ConeGeometry(0.08, 0.22, 16);

    const zConeMat = new THREE.MeshBasicMaterial({ color: 0x8b5cf6 });
    const zCone = new THREE.Mesh(coneGeo, zConeMat);
    zCone.position.set(0, axisLength, 0);
    axisGroup.add(zCone);

    const xConeMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e });
    const xCone = new THREE.Mesh(coneGeo, xConeMat);
    xCone.position.set(axisLength, 0, 0);
    xCone.rotation.z = -Math.PI / 2;
    axisGroup.add(xCone);

    const yConeMat = new THREE.MeshBasicMaterial({ color: 0x10b981 });
    const yCone = new THREE.Mesh(coneGeo, yConeMat);
    yCone.position.set(0, 0, -axisLength);
    yCone.rotation.x = -Math.PI / 2;
    axisGroup.add(yCone);

    // 6. Labels on Poles and Axes
    const labelOffset = SPHERE_RADIUS * 1.25;

    // |0⟩ at North Pole (+Z)
    const label0 = createLabelSprite('|0⟩', '+Z', '#a78bfa', 'rgba(30, 27, 75, 0.85)');
    label0.position.set(0, labelOffset, 0);
    blochGroup.add(label0);

    // |1⟩ at South Pole (-Z)
    const label1 = createLabelSprite('|1⟩', '-Z', '#a78bfa', 'rgba(30, 27, 75, 0.85)');
    label1.position.set(0, -labelOffset, 0);
    blochGroup.add(label1);

    // |+⟩ at +X
    const labelPlus = createLabelSprite('|+⟩', '+X', '#fda4af', 'rgba(76, 5, 25, 0.85)');
    labelPlus.position.set(labelOffset, 0, 0);
    blochGroup.add(labelPlus);

    // |-⟩ at -X
    const labelMinus = createLabelSprite('|-⟩', '-X', '#fda4af', 'rgba(76, 5, 25, 0.85)');
    labelMinus.position.set(-labelOffset, 0, 0);
    blochGroup.add(labelMinus);

    // |i⟩ at +Y
    const labelI = createLabelSprite('|i⟩', '+Y', '#6ee7b7', 'rgba(6, 78, 59, 0.85)');
    labelI.position.set(0, 0, -labelOffset);
    blochGroup.add(labelI);

    // |-i⟩ at -Y
    const labelMinusI = createLabelSprite('|-i⟩', '-Y', '#6ee7b7', 'rgba(6, 78, 59, 0.85)');
    labelMinusI.position.set(0, 0, labelOffset);
    blochGroup.add(labelMinusI);

    // 7. State Vector Arrow (Composite Group)
    const stateVectorGroup = new THREE.Group();
    blochGroup.add(stateVectorGroup);

    // Arrow Shaft (Cylinder)
    const shaftGeo = new THREE.CylinderGeometry(0.038, 0.038, 1, 16);
    shaftGeo.translate(0, 0.5, 0); // Origin at base
    const shaftMat = new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x0891b2,
      emissiveIntensity: 0.6,
      roughness: 0.2,
      metalness: 0.8,
    });
    const shaftMesh = new THREE.Mesh(shaftGeo, shaftMat);

    // Arrow Tip (Cone)
    const tipGeo = new THREE.ConeGeometry(0.12, 0.35, 24);
    tipGeo.translate(0, -0.175, 0);
    const tipMat = new THREE.MeshStandardMaterial({
      color: 0x67e8f9,
      emissive: 0x06b6d4,
      emissiveIntensity: 0.9,
      roughness: 0.1,
      metalness: 0.9,
    });
    const tipMesh = new THREE.Mesh(tipGeo, tipMat);
    tipMesh.position.set(0, SPHERE_RADIUS, 0);

    // Tip Halo (Glow point)
    const haloGeo = new THREE.SphereGeometry(0.08, 16, 16);
    const haloMat = new THREE.MeshBasicMaterial({ color: 0xec4899 });
    const haloMesh = new THREE.Mesh(haloGeo, haloMat);
    haloMesh.position.set(0, SPHERE_RADIUS, 0);

    stateVectorGroup.add(shaftMesh);
    stateVectorGroup.add(tipMesh);
    stateVectorGroup.add(haloMesh);

    // 8. Projection Guides (Dashed Lines)
    const projLineMat = new THREE.LineDashedMaterial({
      color: 0x38bdf8,
      dashSize: 0.1,
      gapSize: 0.05,
      transparent: true,
      opacity: 0.6,
    });

    const projGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0, 0),
    ]);
    const projLineVertical = new THREE.Line(projGeo, projLineMat);
    projLineVertical.computeLineDistances();
    blochGroup.add(projLineVertical);

    const projEquatorGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0, 0),
    ]);
    const projLineEquator = new THREE.Line(projEquatorGeo, projLineMat);
    projLineEquator.computeLineDistances();
    blochGroup.add(projLineEquator);

    // Equator Foot Marker
    const footGeo = new THREE.RingGeometry(0.04, 0.09, 24);
    footGeo.rotateX(Math.PI / 2);
    const footMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide });
    const footMesh = new THREE.Mesh(footGeo, footMat);
    blochGroup.add(footMesh);

    // 9. Coordinate Grid Disc on Equator Plane
    const diskGeo = new THREE.RingGeometry(0.05, SPHERE_RADIUS, 48, 8);
    diskGeo.rotateX(Math.PI / 2);
    const diskMat = new THREE.MeshBasicMaterial({
      color: 0x0284c7,
      transparent: true,
      opacity: 0.04,
      side: THREE.DoubleSide,
    });
    const diskMesh = new THREE.Mesh(diskGeo, diskMat);
    blochGroup.add(diskMesh);

    // Resize Handler (window + container ResizeObserver for sticky/responsive sizing)
    const handleResize = () => {
      if (!container || !renderer || !camera) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w === 0 || h === 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    window.addEventListener('resize', handleResize);
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    // Clamp pan offset / controls.target in camera screen space scaled to camera distance
    // so the sphere can move freely around its box without ever leaving the container bounds
    const clampPanBounds = () => {
      const distance = camera.position.distanceTo(controls.target);
      const vFovRad = THREE.MathUtils.degToRad(camera.fov);
      const halfH = distance * Math.tan(vFovRad * 0.5);
      const halfW = halfH * camera.aspect;

      const maxPanX = THREE.MathUtils.clamp(halfW - SPHERE_RADIUS * 0.82, 0.45, 2.8);
      const maxPanY = THREE.MathUtils.clamp(halfH - SPHERE_RADIUS * 0.92, 0.35, 2.2);
      const maxPanZ = Math.min(maxPanX, maxPanY);

      camera.updateMatrixWorld();
      _camRight.setFromMatrixColumn(camera.matrixWorld, 0).normalize();
      _camUp.setFromMatrixColumn(camera.matrixWorld, 1).normalize();
      _camForward.setFromMatrixColumn(camera.matrixWorld, 2).normalize();

      const projX = THREE.MathUtils.clamp(controls.target.dot(_camRight), -maxPanX, maxPanX);
      const projY = THREE.MathUtils.clamp(controls.target.dot(_camUp), -maxPanY, maxPanY);
      const projZ = THREE.MathUtils.clamp(controls.target.dot(_camForward), -maxPanZ, maxPanZ);

      _clampedTarget
        .set(0, 0, 0)
        .addScaledVector(_camRight, projX)
        .addScaledVector(_camUp, projY)
        .addScaledVector(_camForward, projZ);

      _panDelta.subVectors(_clampedTarget, controls.target);
      if (_panDelta.lengthSq() > 1e-10) {
        controls.target.copy(_clampedTarget);
        camera.position.add(_panDelta);
      }
    };

    // Animation & Render Loop
    let animationFrameId: number;
    const clock = new THREE.Clock();

    const animate = () => {
      const delta = Math.min(clock.getDelta(), 0.05);

      // Smoothly damp camera and target back to dead-center default when requested
      if (resettingCameraRef.current) {
        const dampAlpha = 1 - Math.exp(-8 * delta);
        camera.position.lerp(DEFAULT_CAMERA_POS, dampAlpha);
        controls.target.lerp(DEFAULT_TARGET, dampAlpha);

        if (
          camera.position.distanceTo(DEFAULT_CAMERA_POS) < 0.01 &&
          controls.target.distanceTo(DEFAULT_TARGET) < 0.01
        ) {
          camera.position.copy(DEFAULT_CAMERA_POS);
          controls.target.copy(DEFAULT_TARGET);
          resettingCameraRef.current = false;
        }
      }

      // Damping interpolation using SLERP on unit vector to ensure pure state remains on sphere surface
      const cur = currentVecRef.current;
      const target = targetVecRef.current;

      const curLen = cur.length();
      const targetLen = target.length();

      if (curLen > 1e-4 && targetLen > 1e-4) {
        const uCur = cur.clone().normalize();
        const uTarget = target.clone().normalize();
        const dot = Math.max(-1, Math.min(1, uCur.dot(uTarget)));

        if (dot < 0.9995) {
          const qCur = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), uCur);
          const qTarget = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), uTarget);
          qCur.slerp(qTarget, 0.16);
          const nextDir = new THREE.Vector3(0, 1, 0).applyQuaternion(qCur);
          cur.copy(nextDir.multiplyScalar(SPHERE_RADIUS));
        } else {
          cur.copy(target);
        }
      } else {
        cur.lerp(target, 0.16);
      }

      // Update state vector rotation
      const len = cur.length();
      if (len > 0.001) {
        stateVectorGroup.visible = true;
        const dir = cur.clone().normalize();
        const quat = new THREE.Quaternion();
        quat.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
        stateVectorGroup.setRotationFromQuaternion(quat);
        shaftMesh.scale.set(1, len, 1);
        tipMesh.position.set(0, len, 0);
        haloMesh.position.set(0, len, 0);

        // Update Projection lines:
        // From current state tip (cur.x, cur.y, cur.z) down to equator (cur.x, 0, cur.z)
        const posAttrVert = projLineVertical.geometry.attributes.position as THREE.BufferAttribute;
        posAttrVert.setXYZ(0, cur.x, cur.y, cur.z);
        posAttrVert.setXYZ(1, cur.x, 0, cur.z);
        posAttrVert.needsUpdate = true;
        projLineVertical.computeLineDistances();

        // From origin (0,0,0) to equator foot (cur.x, 0, cur.z)
        const posAttrEq = projLineEquator.geometry.attributes.position as THREE.BufferAttribute;
        posAttrEq.setXYZ(0, 0, 0, 0);
        posAttrEq.setXYZ(1, cur.x, 0, cur.z);
        posAttrEq.needsUpdate = true;
        projLineEquator.computeLineDistances();

        footMesh.position.set(cur.x, 0, cur.z);
      }

      controls.update();
      clampPanBounds();
      renderer.render(scene, camera);

      animationFrameId = requestAnimationFrame(animate);
    };

    animate();

    return () => {
      cancelAnimationFrame(animationFrameId);
      resizeObserver.disconnect();
      window.removeEventListener('resize', handleResize);
      controls.removeEventListener('start', handleControlStart);
      controls.dispose();
      renderer.dispose();
      sphereGeo.dispose();
      sphereMat.dispose();
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Sync OrbitControls mouse/touch bindings with Move vs Rotate mode
  useEffect(() => {
    const controls = controlsRef.current;
    if (!controls) return;

    if (interactionMode === 'pan') {
      controls.mouseButtons = {
        LEFT: THREE.MOUSE.PAN,
        MIDDLE: THREE.MOUSE.DOLLY,
        RIGHT: THREE.MOUSE.PAN,
      };
      controls.touches = {
        ONE: THREE.TOUCH.PAN,
        TWO: THREE.TOUCH.DOLLY_PAN,
      };
    } else {
      controls.mouseButtons = {
        LEFT: THREE.MOUSE.ROTATE,
        MIDDLE: THREE.MOUSE.DOLLY,
        RIGHT: THREE.MOUSE.PAN,
      };
      controls.touches = {
        ONE: THREE.TOUCH.ROTATE,
        TWO: THREE.TOUCH.DOLLY_PAN,
      };
    }
  }, [interactionMode]);

  // Dynamically update Great Circle trajectory path on state or toggle changes
  useEffect(() => {
    const group = trajectoryGroupRef.current;
    if (!group) return;

    // Dispose previous trajectory meshes/lines
    while (group.children.length > 0) {
      const child = group.children[0];
      group.remove(child);
      if ((child as THREE.Mesh).geometry) {
        (child as THREE.Mesh).geometry.dispose();
      }
      if ((child as THREE.Mesh).material) {
        const mat = (child as THREE.Mesh).material;
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
        else mat.dispose();
      }
    }

    if (!isTrajectoryActive || !trajectory || trajectory.length === 0) {
      return;
    }

    const surfaceRadius = SPHERE_RADIUS * 1.008;

    // 1. Waypoint Spheres at historical states (strictly on sphere surface)
    trajectory.forEach((coord, index) => {
      const pt = quantumToThree(coord.x, coord.y, coord.z, surfaceRadius);
      const isStart = index === 0;
      const isLatest = index === trajectory.length - 1;

      const beadGeo = new THREE.SphereGeometry(isLatest ? 0.055 : 0.038, 16, 16);
      const beadMat = new THREE.MeshBasicMaterial({
        color: isStart ? 0xa855f7 : isLatest ? 0xff00ff : 0xe879f9,
        transparent: true,
        opacity: isLatest ? 0.95 : 0.8,
        depthWrite: false,
      });
      const beadMesh = new THREE.Mesh(beadGeo, beadMat);
      beadMesh.renderOrder = 8;
      beadMesh.position.copy(pt);
      group.add(beadMesh);
    });

    // 2. Smooth Great Circle Arcs along sphere surface (SLERP)
    if (trajectory.length >= 2) {
      const allArcPoints: THREE.Vector3[] = [];

      for (let i = 0; i < trajectory.length - 1; i++) {
        const p1 = quantumToThree(trajectory[i].x, trajectory[i].y, trajectory[i].z);
        const p2 = quantumToThree(trajectory[i + 1].x, trajectory[i + 1].y, trajectory[i + 1].z);
        const arc = interpolateGreatCircleArc(p1, p2, 36, surfaceRadius);

        if (i === 0) {
          allArcPoints.push(...arc);
        } else {
          // Skip first point to prevent duplicate vertex
          allArcPoints.push(...arc.slice(1));
        }
      }

      if (allArcPoints.length > 1) {
        // Glowing Core Line - Magenta 0xff00ff
        const lineGeo = new THREE.BufferGeometry().setFromPoints(allArcPoints);
        const lineMat = new THREE.LineBasicMaterial({
          color: 0xff00ff, // Glowing Magenta
          linewidth: 3,
          transparent: true,
          opacity: 0.95,
          depthWrite: false,
        });
        const pathLine = new THREE.Line(lineGeo, lineMat);
        pathLine.renderOrder = 7;
        group.add(pathLine);

        // Soft Outer Halo Line - Magenta 0xff00ff
        const haloGeo = new THREE.BufferGeometry().setFromPoints(allArcPoints);
        const haloMat = new THREE.LineBasicMaterial({
          color: 0xff00ff, // Outer Magenta Glow
          transparent: true,
          opacity: 0.45,
          linewidth: 5,
          depthWrite: false,
        });
        const haloLine = new THREE.Line(haloGeo, haloMat);
        haloLine.renderOrder = 6;
        group.add(haloLine);
      }
    }
  }, [trajectory, isTrajectoryActive]);

  return (
    <div className="sticky top-4 w-full h-[calc(100vh-140px)] min-h-[460px] max-h-[680px] bg-gradient-to-b from-[#090e1c] via-[#070b14] to-[#050810] rounded-2xl border border-slate-800/80 shadow-2xl flex flex-col overflow-hidden group">
      {/* Top Header / Spec Overlay */}
      <div className="absolute top-3 left-0 right-0 px-3 sm:px-4 z-10 flex items-center justify-between gap-2 w-full pointer-events-none">
        {/* BLOCH SPHERE badge on the far left */}
        <div className="flex items-center px-2.5 py-1 rounded-md bg-slate-900/90 border border-cyan-500/30 text-xs font-mono text-cyan-400 pointer-events-auto shrink-0 whitespace-nowrap shadow-sm">
          <span className="w-2 h-2 rounded-full bg-cyan-400 mr-2 shadow-[0_0_8px_#06b6d4]"></span>
          <span>BLOCH SPHERE</span>
        </div>

        {/* Right Controls: Move/Rotate toggle, Center reset, and Trajectory toggle */}
        <div className="flex items-center gap-1.5 pointer-events-auto shrink-0 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {/* Move / Rotate Mode Toggle */}
          <button
            type="button"
            onClick={() =>
              setInteractionMode((prev) => (prev === 'rotate' ? 'pan' : 'rotate'))
            }
            className={`px-2.5 py-1 text-xs rounded-md transition font-mono border flex items-center gap-1.5 shrink-0 whitespace-nowrap cursor-pointer shadow-sm ${
              interactionMode === 'pan'
                ? 'bg-cyan-500/20 border-cyan-400/60 text-cyan-300 shadow-[0_0_10px_rgba(6,182,212,0.25)]'
                : 'bg-slate-800/75 border-slate-700 text-slate-300 hover:text-cyan-300 hover:border-cyan-500/40'
            }`}
            title={
              interactionMode === 'pan'
                ? 'Move mode active (Left-drag pans sphere). Click to switch to Rotate mode.'
                : 'Rotate mode active (Left-drag spins sphere; Right-click or Shift+Drag pans). Click to switch to Move mode.'
            }
          >
            {interactionMode === 'pan' ? (
              <>
                <Move className="w-3.5 h-3.5" />
                <span>Move</span>
              </>
            ) : (
              <>
                <Rotate3d className="w-3.5 h-3.5" />
                <span>Rotate</span>
              </>
            )}
          </button>

          {/* Smooth Center Reset Button */}
          <button
            type="button"
            onClick={handleRecenter}
            className="px-2 py-1 text-xs rounded-md transition font-mono border border-slate-700 bg-slate-800/75 text-slate-300 hover:text-cyan-300 hover:border-cyan-500/50 flex items-center gap-1 shrink-0 whitespace-nowrap cursor-pointer shadow-sm"
            title="Smoothly reset sphere position and zoom to center"
          >
            <Crosshair className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Center</span>
          </button>

          {/* Trajectory toggle button */}
          <button
            type="button"
            onClick={handleToggleTrajectory}
            className={`px-2.5 py-1 text-xs rounded-md transition font-mono border flex items-center space-x-1.5 shrink-0 whitespace-nowrap cursor-pointer shadow-sm ${
              isTrajectoryActive
                ? 'bg-slate-800/80 border-fuchsia-500/50 text-fuchsia-300 shadow-[0_0_10px_rgba(255,0,255,0.25)]'
                : 'bg-slate-800/50 border-slate-700 text-slate-400 hover:text-slate-200'
            }`}
            title="Toggle State Trajectory Path"
          >
            <span
              className={`w-2 h-2 rounded-full transition-colors ${
                isTrajectoryActive ? 'bg-[#ff00ff] shadow-[0_0_6px_#ff00ff]' : 'bg-slate-600'
              }`}
            />
            <span>Trajectory</span>
          </button>
        </div>
      </div>

      {/* 3D WebGL Canvas Container */}
      <div
        ref={mountRef}
        className={`w-full h-full flex-1 min-h-0 ${
          interactionMode === 'pan'
            ? 'cursor-move'
            : 'cursor-grab active:cursor-grabbing'
        }`}
      />

      {/* Bottom Floating Telemetry Bar */}
      <div className="absolute bottom-3 left-4 right-4 z-10 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        {/* Realtime Derived Bloch Coordinates */}
        <div className="flex items-center space-x-2 bg-slate-900/90 border border-slate-800/90 rounded-lg px-3 py-1.5 pointer-events-auto shadow-lg text-xs font-mono">
          <span className="text-slate-400">Coords:</span>
          <span className="text-rose-400 font-semibold">x = {blochCoords.x.toFixed(3)}</span>
          <span className="text-slate-600">|</span>
          <span className="text-emerald-400 font-semibold">y = {blochCoords.y.toFixed(3)}</span>
          <span className="text-slate-600">|</span>
          <span className="text-violet-400 font-semibold">z = {blochCoords.z.toFixed(3)}</span>
        </div>

        {/* Spherical Angles: Polar θ and Azimuthal φ */}
        <div className="flex items-center space-x-2 bg-slate-900/90 border border-slate-800/90 rounded-lg px-3 py-1.5 pointer-events-auto shadow-lg text-xs font-mono">
          <span className="text-slate-400">Angles:</span>
          <span className="text-cyan-300">
            θ = {(blochCoords.theta * (180 / Math.PI)).toFixed(1)}°
          </span>
          <span className="text-slate-600">|</span>
          <span className="text-fuchsia-300">
            φ = {(blochCoords.phi * (180 / Math.PI)).toFixed(1)}°
          </span>
        </div>

        {/* Interaction Hint */}
        <div className="hidden md:flex items-center text-[11px] text-slate-500 font-mono space-x-1">
          <Compass className="w-3.5 h-3.5" />
          <span>
            {interactionMode === 'pan'
              ? 'Drag to move • Scroll to zoom'
              : 'Drag to rotate • Shift+Drag to move • Scroll to zoom'}
          </span>
        </div>
      </div>
    </div>
  );
};
