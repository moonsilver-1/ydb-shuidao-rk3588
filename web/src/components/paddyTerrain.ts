import * as THREE from 'three';
import type { Plot } from '@/types/domain';
import { RISK_LEVEL_META } from '@/utils/constants';

function randomSequence(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

// A single clump is reused along each planting row. The raised midrib catches the grazing light.
function riceGeometry(ripe: boolean) {
  const vertices: number[] = [], colors: number[] = [], indices: number[] = [];
  const rng = randomSequence(ripe ? 19 : 67);
  const green = new THREE.Color(ripe ? '#77883c' : '#27532e');
  const tip = new THREE.Color(ripe ? '#d0bd66' : '#a8bf62');
  const shade = new THREE.Color();
  for (let leaf = 0; leaf < 8; leaf++) {
    const first = vertices.length / 3;
    const angle = leaf * 2.4 + rng() * 0.45;
    const height = 0.24 + rng() * 0.21;
    const reach = 0.09 + rng() * 0.16;
    for (let step = 0; step <= 6; step++) {
      const t = step / 6;
      const radius = reach * t * t;
      const y = height * (1.6 * t - 0.72 * t * t);
      const halfWidth = (0.003 + 0.013 * Math.sin(Math.PI * t)) * (1 - t * t);
      for (let side = -1; side <= 1; side++) {
        vertices.push(radius * Math.cos(angle) - side * halfWidth * Math.sin(angle),
          y + (side === 0 ? halfWidth * 0.4 : 0), radius * Math.sin(angle) + side * halfWidth * Math.cos(angle));
        shade.copy(green).lerp(tip, t * 0.85).multiplyScalar(side === -1 ? 0.78 : 1);
        colors.push(shade.r, shade.g, shade.b);
      }
      if (step) {
        const i = first + step * 3;
        indices.push(i - 3, i, i - 2, i - 2, i, i + 1, i - 2, i + 1, i - 1, i - 1, i + 1, i + 2);
      }
    }
  }
  if (ripe) {
    const grain = new THREE.SphereGeometry(1, 5, 3).toNonIndexed();
    const grainVerts = grain.getAttribute('position');
    // Two grain-bearing panicles curve away from the upright central culm.
    for (let stem = 0; stem < 2; stem++) {
      const sign = stem ? 1 : -1;
      const arc = (t: number) => new THREE.Vector3(sign * 0.15 * t * t, 0.48 * t - 0.21 * t ** 4, 0.05 * t);
      for (let k = 0; k < 12; k++) {
        const a = arc(k / 12), b = arc((k + 1) / 12), base = vertices.length / 3;
        vertices.push(a.x - 0.002, a.y, a.z, a.x + 0.002, a.y, a.z, b.x - 0.002, b.y, b.z, b.x + 0.002, b.y, b.z);
        for (let v = 0; v < 4; v++) colors.push(0.48, 0.37, 0.09);
        indices.push(base, base + 1, base + 2, base + 2, base + 1, base + 3);
        if (k < 7) continue;
        for (let side = -1; side <= 1; side += 2) {
          const first = vertices.length / 3;
          for (let v = 0; v < grainVerts.count; v++) {
            vertices.push(b.x + 0.007 * grainVerts.getX(v), b.y - 0.012 + 0.018 * grainVerts.getY(v),
              b.z + side * 0.008 + 0.006 * grainVerts.getZ(v));
            colors.push(0.70, 0.46 + k * 0.009, 0.13);
            indices.push(first + v);
          }
        }
      }
    }
    grain.dispose();
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function terrainTexture(water: boolean) {
  const size = 128, pixels = new Uint8Array(size * size * 4);
  const rng = randomSequence(water ? 43 : 97);
  for (let z = 0; z < size; z++) {
    for (let x = 0; x < size; x++) {
      const n = rng();
      const variation = water ? 4 * Math.sin(z * Math.PI / 6.4 + 1.4 * Math.sin(x * Math.PI / 32)) + 4 * n
        : 29 * n + Math.sin(x / 6) * Math.sin(z / 9) * 9;
      const rgb = water ? [95, 132, 117] : [119, 111, 70];
      for (let c = 0; c < 3; c++) pixels[(z * size + x) * 4 + c] = rgb[c] + variation;
      pixels[(z * size + x) * 4 + 3] = 255;
    }
  }
  const texture = new THREE.DataTexture(pixels, size, size);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(water ? 3 : 6, water ? 6 : 4);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

function surroundingFields() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rng = randomSequence(71);
  ctx.fillStyle = '#a6a379';
  ctx.fillRect(0, 0, size, size);
  const palette = ['#768d5c', '#9b985e', '#667f52', '#879956', '#788b4d', '#839668'];
  for (let y = 0; y < size; y += 128) {
    for (let x = 0; x < size; x += 128) {
      ctx.fillStyle = palette[Math.floor(rng() * palette.length)];
      ctx.fillRect(x + 3, y + 4, 123, 121);
      for (let row = 0; row < 39; row++) {
        ctx.fillStyle = row % 3 ? '#354b2a25' : '#eef1ac25';
        ctx.fillRect(x + 4, y + 5 + row * 3.1, 120, 1);
      }
    }
    ctx.fillStyle = '#87a59a';
    ctx.fillRect(0, y, size, 3);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(14, 14);
  texture.anisotropy = 4;
  return texture;
}

function canopyTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 192;
  const ctx = canvas.getContext('2d')!;
  const rng = randomSequence(413);
  // Layer small, uneven leaf clusters from the shaded crown up to its sunlit edge.
  for (let cluster = 0; cluster < 95; cluster++) {
    const angle = rng() * Math.PI * 2, radius = Math.sqrt(rng());
    const x = 96 + Math.cos(angle) * radius * 70;
    const y = 100 + Math.sin(angle) * radius * 73;
    const light = 20 + (1 - (x + y) / 384) * 18 + rng() * 6;
    for (let leaf = 0; leaf < 70; leaf++) {
      const a = rng() * Math.PI * 2, r = Math.sqrt(rng()) * 15;
      ctx.fillStyle = 'hsl(' + (80 + rng() * 16) + ' 26% ' + (light + rng() * 10 - r * 0.4) + '%)';
      ctx.beginPath();
      ctx.ellipse(x + Math.cos(a) * r, y + Math.sin(a) * r, 1.5 + rng() * 2, 1 + rng(), a, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

function morningSky(scene: THREE.Scene) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024; canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const sky = ctx.createLinearGradient(0, 0, 0, 270);
  sky.addColorStop(0, '#77a8bd'); sky.addColorStop(0.65, '#a8ced8');
  sky.addColorStop(0.94, '#e5e4ce'); sky.addColorStop(1, '#cbd7bd');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, 1024, 512);
  const rng = randomSequence(122);
  for (let bank = 0; bank < 31; bank++) {
    const x = rng() * 1024, y = 135 + rng() * 107;
    for (let puff = 0; puff < 19; puff++) {
      ctx.save();
      ctx.translate(x + rng() * 64, y + rng() * 5); ctx.scale(3.4, 0.65);
      const r = 5 + rng() * 8, glow = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
      glow.addColorStop(0, 'rgba(255,252,231,0.12)'); glow.addColorStop(1, 'rgba(255,252,231,0)');
      ctx.fillStyle = glow; ctx.fillRect(-r, -r, 2 * r, 2 * r); ctx.restore();
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(108, 32, 20), new THREE.MeshBasicMaterial({
    map, side: THREE.BackSide, fog: false, depthWrite: false,
  }));
  dome.renderOrder = -1;
  scene.add(dome);
  return map;
}

export function makePaddies(scene: THREE.Scene, plots: Plot[]) {
  const width = (Math.max(...plots.map(p => p.grid.col)) + 1) * 2.5;
  const depth = (Math.max(...plots.map(p => p.grid.row)) + 1) * 2.8;
  const centers = new Map<string, THREE.Vector3>();
  const targets: THREE.Object3D[] = [];
  const overlays: THREE.Mesh[] = [];
  const rng = randomSequence(1234);
  const soil = terrainTexture(false), water = terrainTexture(true);
  const land = new THREE.MeshStandardMaterial({ map: soil, roughness: 0.98 });
  const irrigation = new THREE.MeshStandardMaterial({ map: water, bumpMap: water, bumpScale: 0.015, roughness: 0.28, metalness: 0.18 });
  const unit = new THREE.BoxGeometry();
  function slab(x: number, y: number, z: number, w: number, h: number, d: number, material: THREE.Material) {
    const block = new THREE.Mesh(unit, material);
    block.position.set(x, y, z); block.scale.set(w, h, d); block.receiveShadow = true;
    scene.add(block);
    return block;
  }
  slab(0, -0.16, 0, width + 0.45, 0.26, depth + 0.55, land);
  for (let z = -depth / 2; z <= depth / 2; z += 2.8) slab(0, -0.018, z, width + 0.4, 0.014, 0.19, irrigation);
  const landscape = surroundingFields();
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(220, 220), new THREE.MeshStandardMaterial({ map: landscape, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.05; ground.receiveShadow = true; scene.add(ground);

  // Low shelterbelts set off the canals and give a sense of scale at field level.
  const treeCount = 28;
  const canopy = canopyTexture(), sky = morningSky(scene);
  const crowns = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2),
    new THREE.MeshBasicMaterial({ map: canopy, side: THREE.DoubleSide, alphaTest: 0.38 }), treeCount * 5);
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.036, 0.06, 0.65, 6),
    new THREE.MeshStandardMaterial({ color: '#67503a' }), treeCount);
  const twig = new THREE.Object3D();
  for (let i = 0; i < treeCount; i++) {
    const x = -14 + i * 1.02 + rng() * 0.72, z = -depth / 2 - 1.8 - rng() * 1.3;
    const h = 0.65 + rng() * 0.32;
    twig.position.set(x, 0.08, z); twig.scale.set(1, h, 1); twig.rotation.set(0, 0, 0);
    twig.updateMatrix(); trunks.setMatrixAt(i, twig.matrix);
    for (let j = 0; j < 5; j++) {
      const angle = j * 2.4;
      twig.position.set(x + Math.sin(angle) * 0.16, h * 0.59 + rng() * 0.2, z + Math.cos(angle) * 0.14);
      twig.scale.set(0.22 + rng() * 0.12, h * 0.44, 0.21 + rng() * 0.14);
      twig.rotation.set((rng() - 0.5) * 0.32, angle, (rng() - 0.5) * 0.24);
      twig.updateMatrix(); crowns.setMatrixAt(i * 5 + j, twig.matrix);
      crowns.setColorAt(i * 5 + j, new THREE.Color().setScalar(0.6 + rng() * 0.4));
    }
  }
  crowns.castShadow = trunks.castShadow = true;
  scene.add(crowns, trunks);

  const plant = new THREE.Object3D(), tint = new THREE.Color();
  const leaves = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.72 });
  const ripe = (plot: Plot) => plot.stage === '抽穗期' || plot.stage === '灌浆期';
  for (const mature of [false, true]) {
    const group = plots.filter(plot => ripe(plot) === mature);
    if (!group.length) continue;
    const crops = new THREE.InstancedMesh(riceGeometry(mature), leaves, group.length * 14 * 14);
    let i = 0;
    for (const plot of group) {
      const x = (plot.grid.col + 0.5) * 2.5 - width / 2;
      const z = (plot.grid.row + 0.5) * 2.8 - depth / 2;
      centers.set(plot.id, new THREE.Vector3(x, 0.1, z));
      const tile = slab(x, -0.018, z, 2.32, 0.035, 2.43, irrigation);
      tile.userData.id = plot.id; targets.push(tile);
      const risk = slab(x, 0.43, z, 2.29, 0.005, 2.40, new THREE.MeshBasicMaterial({
        color: RISK_LEVEL_META[plot.riskLevel].color, transparent: true, opacity: 0.38, depthWrite: false,
      }));
      risk.visible = false; overlays.push(risk);
      for (let row = 0; row < 14; row++) {
        for (let col = 0; col < 14; col++) {
          plant.position.set(x + (col - 6.5) * 0.16 + (rng() - 0.5) * 0.027, 0,
            z + (row - 6.5) * 0.17 + (rng() - 0.5) * 0.036);
          const scale = (plot.stage === '分蘖期' ? 0.68 : 0.88) + rng() * 0.20;
          plant.scale.setScalar(scale);
          plant.rotation.y = rng() * Math.PI * 2;
          plant.updateMatrix(); crops.setMatrixAt(i, plant.matrix);
          tint.setRGB(0.84 + 0.16 * rng(), 0.86 + 0.14 * rng(), 0.82);
          crops.setColorAt(i++, tint);
        }
      }
    }
    crops.castShadow = crops.receiveShadow = true;
    scene.add(crops);
  }
  // The selected boundary rests on the bunds, leaving the crop canopy unobstructed.
  const border = new THREE.Group();
  const enamel = new THREE.MeshBasicMaterial({ color: '#fff5ac' });
  for (const side of [-1, 1]) {
    for (const across of [true, false]) {
      const rail = new THREE.Mesh(unit, enamel);
      rail.position.set(across ? 0 : side * 1.19, 0, across ? side * 1.24 : 0);
      rail.scale.set(across ? 2.40 : 0.035, 0.025, across ? 0.035 : 2.5);
      border.add(rail);
    }
  }
  scene.add(border);
  return { width, depth, centers, targets, overlays, border, textures: [soil, water, landscape, canopy, sky] };
}
