import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Focus, Footprints, Layers, Map as MapIcon, Minus, Plus, RotateCcw } from 'lucide-react';
import type { Plot } from '@/types/domain';
import { RISK_LEVEL_META } from '@/utils/constants';
import { makePaddies } from './paddyTerrain';

import { fieldWalk, type WalkCommand } from './fieldWalk';

const walkKeys: Record<string, WalkCommand | undefined> = {
  w: 'forward', s: 'back', a: 'left', d: 'right',
  ArrowUp: 'forward', ArrowDown: 'back', ArrowLeft: 'left', ArrowRight: 'right',
};

interface Props {
  initialWalk?: boolean;
  plots: Plot[];
  selected: string;
  onSelect: (id: string) => void;
  onUnavailable: () => void;
}

export default function FieldScene({ plots, selected, onSelect, onUnavailable, initialWalk = false }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const compassRef = useRef<HTMLSpanElement>(null);
  const sceneRef = useRef<HTMLDivElement>(null);
  const walkToggle = useRef<HTMLButtonElement>(null);
  const [walking, setWalking] = useState(initialWalk);
  const labelRef = useRef<HTMLDivElement>(null);
  const [showRisk, setShowRisk] = useState(false);
  const actions = useRef<{
    mode: (ground: boolean, id: string) => void;
    step: (command: WalkCommand) => void;
    focus: (id: string) => void;
    risk: (enabled: boolean) => void;
    zoom: (factor: number) => void;
    reset: () => void;
  }>();
  useEffect(() => {
    const host = hostRef.current;
    if (!host || !plots.length) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'low-power' });
    } catch {
      onUnavailable();
      return;
    }
    const canvas = renderer.domElement;
    host.appendChild(canvas);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#c4d3c2');
    scene.fog = new THREE.FogExp2('#c4d3c2', 0.016);
    scene.add(new THREE.HemisphereLight(0xfff6db, 0x6b785b, 1.45));
    const sun = new THREE.DirectionalLight(0xffedc3, 2.05);
    sun.position.set(-5, 8, -4);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 7, bottom: -7, near: 0.1, far: 26 });
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.normalBias = 0.012;
    scene.add(sun);

    const terrain = makePaddies(scene, plots);
    const camera = new THREE.PerspectiveCamera(36, 1, 0.04, 140);
    const controls = new OrbitControls(camera, canvas);
    controls.minDistance = 1.1; controls.maxDistance = 48;
    controls.minPolarAngle = 0.02; controls.maxPolarAngle = Math.PI * 0.465;
    controls.enablePan = true;
    controls.maxTargetRadius = Math.max(terrain.width, terrain.depth) * 0.7;
    controls.target.set(0, 0.12, 0);
    const markers = Array.from(labelRef.current?.querySelectorAll<HTMLButtonElement>('button') ?? []);
    const spot = new THREE.Vector3();
    let ground = false, active = '';
    function render() {
      renderer.render(scene, camera);
      if (ground) {
        const arrow = compassRef.current;
        if (arrow) {
          arrow.style.left = (0.5 + camera.position.x / terrain.width) * 100 + '%';
          arrow.style.top = (0.5 + camera.position.z / terrain.depth) * 100 + '%';
          arrow.style.transform = 'translate(-50%, -50%) rotate(' + -camera.rotation.y + 'rad)';
        }
        return;
      }
      for (const marker of markers) {
        const center = terrain.centers.get(marker.value);
        if (!center) continue;
        spot.copy(center); spot.y += 0.36; spot.project(camera);
        marker.style.visibility = Math.abs(spot.x) > 0.96 || Math.abs(spot.y) > 0.92 || Math.abs(spot.z) > 1 ? 'hidden' : 'visible';
        marker.style.left = (spot.x + 1) * 50 + '%';
        marker.style.top = (1 - spot.y) * 50 + '%';
      }
    }
    let frame = 0;
    function stopTravel() { cancelAnimationFrame(frame); frame = 0; }
    const overview = new THREE.Vector3();
    const homeTarget = new THREE.Vector3(0, 0.12, 0);
    function travel(target: THREE.Vector3, eye: THREE.Vector3) {
      stopTravel();
      const from = camera.position.clone(), aim = controls.target.clone();
      const start = performance.now();
      const duration = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 450;
      function tick(now: number) {
        const t = duration ? Math.min(1, (now - start) / duration) : 1;
        const eased = t * t * (3 - 2 * t);
        camera.position.lerpVectors(from, eye, eased);
        controls.target.lerpVectors(aim, target, eased);
        controls.update();
        if (t < 1) frame = requestAnimationFrame(tick);
      }
      tick(start);
    }
    function focus(id: string) {
      const center = terrain.centers.get(id);
      if (!center) return;
      const target = center.clone(); target.y = 0.23;
      const direction = camera.position.clone().sub(controls.target); direction.y = 0;
      direction.normalize().multiplyScalar(2.25);
      direction.y = 1.15;
      travel(target, target.clone().add(direction));
    }
    const walk = fieldWalk(camera, render);
    actions.current = {
      step: walk.step,
      mode(next, id) {
        const changed = next !== ground;
        const jump = changed || active !== id;
        ground = next; active = id;
        controls.enabled = !ground;
        const center = terrain.centers.get(id);
        terrain.border.visible = !ground && Boolean(center);
        if (changed) {
          stopTravel(); walk.stop();
          camera.fov = ground ? 62 : 36; camera.updateProjectionMatrix();
        }
        if (ground && center && jump) walk.enter(center);
        if (!ground && changed) {
          camera.position.copy(overview); controls.target.copy(homeTarget); controls.update();
        }
        if (center) terrain.border.position.copy(center);
        render();
      },
      risk(enabled) { terrain.overlays.forEach(mesh => { mesh.visible = enabled; }); render(); },
      focus,
      zoom(factor) {
        const offset = camera.position.clone().sub(controls.target);
        offset.setLength(THREE.MathUtils.clamp(offset.length() * factor, controls.minDistance, controls.maxDistance));
        travel(controls.target.clone(), controls.target.clone().add(offset));
      },
      reset() { travel(homeTarget, overview); },
    };
    let previousAspect = 0;
    function resize() {
      const w = host!.clientWidth, h = host!.clientHeight;
      if (!w || !h) return;
      const aspect = w / h;
      const distance = Math.max(terrain.depth * 1.4, Math.hypot(terrain.width, terrain.depth) * 1.76 / aspect);
      overview.set(0.35, 0.86, 0.95).normalize().multiplyScalar(distance).add(homeTarget);
      if (!ground && (!previousAspect || Math.abs(aspect / previousAspect - 1) > 0.35)) {
        stopTravel(); camera.position.copy(overview); controls.target.copy(homeTarget);
      }
      previousAspect = aspect;
      camera.aspect = aspect; camera.updateProjectionMatrix();
      renderer.setSize(w, h, false); if (!ground) controls.update(); render();
    }
    const raycaster = new THREE.Raycaster();
    let start: THREE.Vector2 | null = null;
    function down(e: PointerEvent) {
      if (!e.isPrimary || e.button !== 0) return;
      start = new THREE.Vector2(e.clientX, e.clientY);
      if (ground) {
        sceneRef.current?.focus({ preventScroll: true });
        canvas.setPointerCapture(e.pointerId);
      }
    }
    function move(e: PointerEvent) {
      if (!ground || !start || !e.isPrimary) return;
      walk.look((e.clientX - start.x) * 0.005, (e.clientY - start.y) * 0.004);
      start.set(e.clientX, e.clientY);
    }
    function cancel() {
      start = null;
    }
    function pick(e: MouseEvent) {
      const rect = canvas.getBoundingClientRect();
      const point = new THREE.Vector2((e.clientX - rect.left) / rect.width * 2 - 1, 1 - (e.clientY - rect.top) / rect.height * 2);
      raycaster.setFromCamera(point, camera);
      return raycaster.intersectObjects(terrain.targets, false)[0]?.object.userData.id as string | undefined;
    }
    function up(e: PointerEvent) {
      if (!ground && start && e.isPrimary && e.button === 0 && start.distanceTo(new THREE.Vector2(e.clientX, e.clientY)) <= 5) {
        const id = pick(e);
        if (id) onSelect(id);
      }
      start = null;
    }
    function doubleClick(e: MouseEvent) {
      if (ground) return;
      const id = pick(e);
      if (id) { onSelect(id); focus(id); }
    }
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointercancel', cancel);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('dblclick', doubleClick);
    canvas.addEventListener('webglcontextlost', onUnavailable);
    controls.addEventListener('start', stopTravel);
    controls.addEventListener('change', render);
    const observer = new ResizeObserver(resize);
    observer.observe(host); resize();
    return () => {
      stopTravel(); walk.stop(); observer.disconnect();
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointercancel', cancel);
      canvas.removeEventListener('pointerup', up);
      canvas.removeEventListener('dblclick', doubleClick);
      canvas.removeEventListener('webglcontextlost', onUnavailable);
      controls.removeEventListener('change', render);
      controls.removeEventListener('start', stopTravel);
      controls.dispose();
      actions.current = undefined;
      const materials = new Set<THREE.Material>(), geometries = new Set<THREE.BufferGeometry>();
      scene.traverse(object => {
        if (object instanceof THREE.Mesh) {
          geometries.add(object.geometry);
          for (const mat of Array.isArray(object.material) ? object.material : [object.material]) materials.add(mat);
          if (object instanceof THREE.InstancedMesh) object.dispose();
        }
      });
      geometries.forEach(g => g.dispose()); materials.forEach(m => m.dispose());
      terrain.textures.forEach(texture => texture.dispose()); sun.shadow.dispose();
      renderer.dispose(); renderer.forceContextLoss(); canvas.remove();
    };
  }, [plots, onSelect, onUnavailable]);
  useEffect(() => {
    if (walking) sceneRef.current?.focus({ preventScroll: true });
  }, [walking]);
  useEffect(() => { actions.current?.mode(walking, selected); }, [walking, selected, plots, onSelect, onUnavailable]);
  useEffect(() => { actions.current?.risk(showRisk && !walking); }, [walking, showRisk, plots, onSelect, onUnavailable]);
  return (
    <div className="field-scene" ref={sceneRef} tabIndex={walking ? 0 : -1} role="region" aria-label="三维田间地图"
      onKeyDown={event => {
        if (!walking || event.altKey || event.ctrlKey || event.metaKey) return;
        if (event.key === 'Escape') { setWalking(false); walkToggle.current?.focus(); return; }
        if (event.target instanceof HTMLSelectElement) return;
        const command = walkKeys[event.key.length === 1 ? event.key.toLowerCase() : event.key];
        if (command) { event.preventDefault(); actions.current?.step(command); }
      }}>
      <div ref={hostRef} className="field-scene-canvas" role="img" aria-label={walking ? "沿田埂漫游，拖动环顾田间。上下键移动，左右键转身。" : "三维稻田，拖动旋转，滚轮缩放，双击地块可拉近查看。"} />
      <div className="field-markers" ref={labelRef} hidden={walking}>
        {plots.map(plot => <button key={plot.id} type="button" value={plot.id} aria-label={plot.name}
          aria-pressed={selected === plot.id} onClick={() => onSelect(plot.id)} onDoubleClick={() => actions.current?.focus(plot.id)}>
          {plot.id}{showRisk && <span>{RISK_LEVEL_META[plot.riskLevel].label}</span>}
        </button>)}
      </div>
      <div className="scene-controls">
        <select aria-label="选择地块" value={selected} onChange={e => onSelect(e.target.value)}>
          {plots.map(plot => <option key={plot.id} value={plot.id}>{plot.id} {plot.name}</option>)}
        </select>
        {!walking && <button type="button" aria-pressed={showRisk} onClick={() => setShowRisk(!showRisk)}><Layers size={16} />风险分布</button>}
      </div>
      {walking && <div className="walk-minimap" role="group" aria-label="漫游地块导航"
        style={{ gridTemplateColumns: 'repeat(' + (1 + Math.max(...plots.map(p => p.grid.col), 0)) + ', 1fr)' }}>
        {plots.map(plot => <button key={plot.id} type="button" aria-label={'前往' + plot.name}
          aria-pressed={plot.id === selected} style={{ gridColumn: plot.grid.col + 1, gridRow: plot.grid.row + 1 }}
          onClick={() => onSelect(plot.id)}>{plot.id}</button>)}
        <span className="walk-bearing" ref={compassRef} aria-hidden="true" />
      </div>}
      <div className="scene-navigation">
        <button className="walk-toggle" type="button" ref={walkToggle} aria-pressed={walking}
          onClick={() => setWalking(!walking)}>
          {walking ? <MapIcon size={16} /> : <Footprints size={16} />}{walking ? '返回鸟瞰' : '田间漫游'}
        </button>
        {walking ? <>
          {([{ cmd: 'forward', label: '沿埂前进', Icon: ArrowUp }, { cmd: 'back', label: '沿埂后退', Icon: ArrowDown },
            { cmd: 'left', label: '向左转', Icon: ArrowLeft }, { cmd: 'right', label: '向右转', Icon: ArrowRight }] as const)
            .map(({ cmd, label, Icon }) => <button key={cmd} type="button" title={label} aria-label={label}
              onClick={() => actions.current?.step(cmd)}><Icon size={18} /></button>)}
        </> : <>
        <button type="button" onClick={() => actions.current?.focus(selected)}><Focus size={16} />近看稻株</button>
        <button type="button" title="放大" aria-label="放大" onClick={() => actions.current?.zoom(0.72)}><Plus size={16} /></button>
        <button type="button" title="缩小" aria-label="缩小" onClick={() => actions.current?.zoom(1.4)}><Minus size={16} /></button>
        <button type="button" title="复位视角" aria-label="复位视角" onClick={() => actions.current?.reset()}><RotateCcw size={16} /></button>
        </>}
      </div>
    </div>
  );
}
