import { Component, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { Clone, Line, OrbitControls, useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { UploadedModel } from '../modelService';
import { severityColor, type Severity } from './diagnostics';

/** A component of the machine as the twin sees it: one labelled mesh and the sensors bound to it. */
export type TwinComponent = { id: string; modelId: string; meshPath: string; name: string; severity: Severity;
  readings: { key: string; label: string; value: string; z: number | null; severity: Severity }[] };

type Anchor = { start: [number, number, number]; end: [number, number, number] };
const NORMALIZED_SIZE = 2.5;
const radians = (v: number) => THREE.MathUtils.degToRad(v);
const meshPathOf = (mesh: THREE.Object3D, root: THREE.Object3D) => {
  const parts: number[] = []; let node: THREE.Object3D | null = mesh;
  while (node && node !== root) { const parent: THREE.Object3D | null = node.parent; if (!parent) return ''; parts.unshift(parent.children.indexOf(node)); node = parent; }
  return node === root ? parts.join('/') : '';
};
const resolve = (root: THREE.Object3D, path: string) => {
  let node: THREE.Object3D | undefined = root;
  for (const part of path.split('/')) node = node?.children[Number(part)];
  return node;
};
const materialsOf = (mesh: THREE.Mesh) => Array.isArray(mesh.material) ? mesh.material : [mesh.material];
const resetLook = (m: THREE.Material) => {
  if (!(m instanceof THREE.MeshStandardMaterial)) return;
  m.emissive.copy((m.userData.baseEmissive as THREE.Color | undefined) || new THREE.Color(0)); m.emissiveIntensity = 1;
};

function Environment() {
  const { gl, scene } = useThree();
  useEffect(() => {
    const generator = new THREE.PMREMGenerator(gl); const room = new RoomEnvironment(); const target = generator.fromScene(room);
    scene.environment = target.texture; scene.environmentIntensity = .6;
    return () => { scene.environment = null; target.dispose(); room.dispose(); generator.dispose(); };
  }, [gl, scene]);
  return null;
}

/**
 * One machine model in operate mode: no editing, health-tinted components, hotspot callouts.
 * The JSX structure (root group → normalisation group → Clone) matches Viewer.tsx so saved mesh paths resolve the same way.
 */
function MachineModel({ model, offset, components, selected, onPick, showCallouts, overlay }: { model: UploadedModel; offset: [number, number, number]; overlay: RefObject<HTMLDivElement | null>;
  components: TwinComponent[]; selected: string | null; onPick: (id: string | null) => void; showCallouts: boolean }) {
  const gltf = useGLTF(model.modelUrl);
  const root = useRef<THREE.Group>(null);
  const camera = useThree(state => state.camera);
  const normalization = useMemo(() => {
    const box = new THREE.Box3().setFromObject(gltf.scene);
    if (box.isEmpty()) return { scale: 1, offset: [0, 0, 0] as [number, number, number] };
    const size = box.getSize(new THREE.Vector3()); const center = box.getCenter(new THREE.Vector3());
    const scale = NORMALIZED_SIZE / Math.max(size.x, size.y, size.z, 0.001);
    return { scale, offset: [-center.x * scale, -center.y * scale, -center.z * scale] as [number, number, number] };
  }, [gltf.scene]);

  // Own material copies, so tinting this view never changes the shared cached model used by the scene editor.
  useLayoutEffect(() => {
    const group = root.current; if (!group) return;
    const records = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
    group.traverse(child => {
      if (!(child instanceof THREE.Mesh)) return;
      const original = child.material;
      const copy = (m: THREE.Material) => { const c = m.clone(); if (c instanceof THREE.MeshStandardMaterial) c.userData.baseEmissive = c.emissive.clone(); return c; };
      child.material = Array.isArray(original) ? original.map(copy) : copy(original);
      records.set(child, original);
    });
    return () => { records.forEach((original, mesh) => { materialsOf(mesh).forEach(m => m.dispose()); mesh.material = original; }); };
  }, [gltf.scene]);

  const byPath = useMemo(() => new Map(components.map(c => [c.meshPath, c])), [components]);
  const layoutKey = components.map(c => c.id + '@' + c.meshPath).join('|');
  const [anchors, setAnchors] = useState<Record<string, Anchor>>({});
  // Meshes under each labelled component, found once, so the per-frame tint doesn't walk the model.
  const tinted = useRef<{ mesh: THREE.Mesh; componentPath: string }[]>([]);
  useEffect(() => {
    const group = root.current; if (!group) return;
    group.updateWorldMatrix(true, true);
    const list: { mesh: THREE.Mesh; componentPath: string }[] = [];
    for (const component of components) resolve(group, component.meshPath)?.traverse(child => { if (child instanceof THREE.Mesh) list.push({ mesh: child, componentPath: component.meshPath }); });
    tinted.current = list;
    // Callout anchors: top-centre of each labelled mesh; labels sit above the model, alternating left and right so they don't overlap.
    const modelBox = new THREE.Box3().setFromObject(group.children[0]);
    const out: Record<string, Anchor> = {};
    // Spread along the camera's right direction, so left/right is what the viewer sees.
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion).setY(0).normalize();
    components.forEach((component, index) => {
      const node = resolve(group, component.meshPath); if (!node) return;
      const box = new THREE.Box3().setFromObject(node); if (box.isEmpty()) return;
      const center = box.getCenter(new THREE.Vector3());
      const top = new THREE.Vector3(center.x, box.max.y, center.z);
      const side = components.length === 1 ? 0 : index % 2 ? 1 : -1;
      const end = new THREE.Vector3(center.x, Math.max(box.max.y + .55, modelBox.max.y + .45) + Math.floor(index / 2) * .4, center.z).addScaledVector(right, side * 1.5);
      out[component.id] = { start: group.worldToLocal(top.clone()).toArray() as [number, number, number], end: group.worldToLocal(end).toArray() as [number, number, number] };
    });
    setAnchors(out);
    return () => { for (const { mesh } of list) materialsOf(mesh).forEach(resetLook); };
    // components is captured through layoutKey: readings change every second and must not recompute anchors.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layoutKey, gltf.scene]);

  // Tint: unhealthy components glow in their severity colour (critical ones pulse); the selected one glows brighter.
  useFrame(({ clock }) => {
    for (const { mesh, componentPath } of tinted.current) {
      const component = byPath.get(componentPath); if (!component) continue;
      const isSelected = component.id === selected;
      for (const m of materialsOf(mesh)) {
        if (!(m instanceof THREE.MeshStandardMaterial)) continue;
        if (component.severity === 'ok' || component.severity === 'unknown') {
          if (isSelected) { m.emissive.set('#3ddc97'); m.emissiveIntensity = .3; } else resetLook(m);
          continue;
        }
        m.emissive.set(severityColor(component.severity));
        const level = component.severity === 'critical' ? .45 + .3 * (1 + Math.sin(clock.elapsedTime * 4)) / 2 : .4;
        m.emissiveIntensity = isSelected ? level + .25 : level;
      }
    }
  });

  // Callout labels are plain DOM in the page (not nested React roots inside the canvas): each frame, project the
  // label anchor to the screen and move the matching element. Cheap, and it can't break the page on unmount.
  const world = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera: cam, size }) => {
    const group = root.current; const layer = overlay.current; if (!group || !layer) return;
    for (const component of components) {
      const element = layer.querySelector<HTMLElement>(`[data-callout="${CSS.escape(component.id)}"]`); const anchor = anchors[component.id];
      if (!element) continue;
      if (!anchor) { element.style.opacity = '0'; continue; }
      world.set(...anchor.end); group.localToWorld(world); world.project(cam);
      const behind = world.z > 1;
      element.style.opacity = behind ? '0' : '1';
      element.style.transform = `translate(-50%, -100%) translate(${((world.x + 1) / 2) * size.width}px, ${((1 - world.y) / 2) * size.height}px)`;
    }
  });

  const position: [number, number, number] = [model.position[0] - offset[0], model.position[1] - offset[1], model.position[2] - offset[2]];
  const pick = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation(); const group = root.current; if (!group) return;
    // Walk up from the clicked mesh to the nearest labelled component, so a bolt on the fan cover still picks the fan cover.
    let node: THREE.Object3D | null = event.object;
    while (node && node !== group) { const hit = byPath.get(meshPathOf(node, group)); if (hit) { onPick(hit.id); return; } node = node.parent; }
    onPick(null);
  };
  return <group ref={root} position={position} rotation={model.rotation.map(radians) as [number, number, number]} scale={model.scale} onClick={pick}>
    <group scale={normalization.scale} position={normalization.offset}><Clone object={gltf.scene} /></group>
    {showCallouts && components.map(component => {
      const anchor = anchors[component.id]; if (!anchor) return null;
      const color = severityColor(component.severity);
      return <group key={component.id}>
        <Line points={[anchor.start, anchor.end]} color={color} lineWidth={1.2} transparent opacity={.9} raycast={() => null} />
        <mesh position={anchor.start} raycast={() => null}><sphereGeometry args={[.045, 16, 16]} /><meshBasicMaterial color={color} depthTest={false} /></mesh>
      </group>;
    })}
  </group>;
}

/** Keeps a 3D failure (bad model file, lost WebGL context) inside the stage instead of blanking the whole app. */
class SceneBoundary extends Component<{ children: ReactNode }, { error: string }> {
  state = { error: '' };
  static getDerivedStateFromError(error: unknown) { return { error: error instanceof Error ? error.message : 'The 3D view failed to load.' }; }
  render() { return this.state.error ? <div className="tw-no-model"><b>3D view unavailable</b><p>{this.state.error}</p></div> : this.props.children; }
}

/** Operate-mode 3D view of one machine: the models linked to it, coloured by component health, with glass callouts. */
export function TwinScene({ models, components, selected, onPick, showCallouts }: { models: UploadedModel[]; components: TwinComponent[];
  selected: string | null; onPick: (id: string | null) => void; showCallouts: boolean }) {
  const overlay = useRef<HTMLDivElement>(null);
  const offset = useMemo<[number, number, number]>(() => models.length ? [0, 1, 2].map(i => models.reduce((sum, m) => sum + m.position[i], 0) / models.length) as [number, number, number] : [0, 0, 0], [models]);
  return <SceneBoundary><div className="tw-scene">
    <Canvas shadows dpr={[1, 2]} camera={{ position: [3.4, 2.3, 3.6], fov: 42, near: .02, far: 200 }} gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.15 }}
      onPointerMissed={() => onPick(null)}>
      <color attach="background" args={['#0f1a22']} />
      <Environment />
      <ambientLight intensity={.9} />
      <directionalLight position={[4, 6, 3]} intensity={2.2} castShadow />
      <directionalLight position={[-4, 3, -2]} intensity={.7} />
      <gridHelper args={[14, 28, '#28414f', '#1a2b36']} position={[0, -1.3, 0]} />
      <Suspense fallback={null}>
        {models.map(model => <MachineModel key={model.id} model={model} offset={offset} components={components.filter(c => c.modelId === model.id)} selected={selected} onPick={onPick} showCallouts={showCallouts} overlay={overlay} />)}
      </Suspense>
      <OrbitControls makeDefault enableDamping target={[0, 0, 0]} minDistance={1.2} maxDistance={14} />
    </Canvas>
    <div ref={overlay} className="tw-callouts" aria-label="Component readings">
      {showCallouts && components.map(component => <button type="button" key={component.id} data-callout={component.id} style={{ opacity: 0 }}
        className={`tw-hotspot is-${component.severity}${component.id === selected ? ' is-active' : ''}`} onClick={() => onPick(component.id)}>
        <span className="tw-hotspot-name">{component.name}</span>
        {component.readings.slice(0, 2).map(r => <span key={r.key} className="tw-hotspot-row"><i>{r.label}</i><b>{r.value}</b>{r.z != null && <em>{r.z >= 0 ? '+' : ''}{r.z.toFixed(1)}σ</em>}</span>)}
      </button>)}
    </div>
  </div></SceneBoundary>;
}
