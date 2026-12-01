import * as THREE from 'three';

export type WalkCommand = 'forward' | 'back' | 'left' | 'right';

// The rail follows the dry strip between the flooded beds and the irrigation canal.
const halfX = 1.24, halfZ = 1.27;
const perimeter = 4 * (halfX + halfZ);

export function fieldWalk(camera: THREE.PerspectiveCamera, render: () => void) {
  const center = new THREE.Vector3();
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let distance = 0, destination = 0, pan = 0, tilt = -0.22, frame = 0;

  function paint() {
    const t = THREE.MathUtils.euclideanModulo(distance, perimeter);
    let x = -halfX, z = halfZ;
    if (t < 2 * halfX) x += t;
    else if (t < 2 * (halfX + halfZ)) { x = halfX; z -= t - 2 * halfX; }
    else if (t < 4 * halfX + 2 * halfZ) { x = halfX - (t - 2 * (halfX + halfZ)); z = -halfZ; }
    else z = -halfZ + t - (4 * halfX + 2 * halfZ);
    camera.position.set(center.x + x, 0.53, center.z + z);
    camera.rotation.set(tilt, Math.atan2(x, z) + pan, 0, 'YXZ');
    render();
  }
  function stop() { cancelAnimationFrame(frame); frame = 0; }
  function look(dx: number, dy: number) {
    pan -= dx;
    tilt = THREE.MathUtils.clamp(tilt - dy, -1.05, 0.85);
    paint();
  }
  function step(command: WalkCommand) {
    if (command === 'left' || command === 'right') {
      look(command === 'left' ? -0.25 : 0.25, 0);
      return;
    }
    stop();
    const from = distance, start = performance.now();
    destination += command === 'forward' ? 0.48 : -0.48;
    const tick = (now: number) => {
      const t = reducedMotion.matches ? 1 : Math.min(1, (now - start) / 220);
      distance = THREE.MathUtils.lerp(from, destination, t * t * (3 - 2 * t));
      paint();
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    tick(start);
  }
  return {
    look, step, stop,
    enter(position: THREE.Vector3) {
      stop();
      center.copy(position);
      distance = destination = 0.56;
      pan = 0; tilt = -0.22;
      paint();
    },
  };
}
