// 함께하장 2.0 — 고퀄 3D 소품(GLB) 통합 모듈
// assets/podium.glb · assets/chair.glb · assets/spotlight.glb 를 강당 무대와 객석에 배치합니다.
// 모델은 모두 높이 1.0 정규화 · Y-up · 바닥 원점(0,0,0)입니다.
import * as THREE from './three.module.min.js';
import { GLTFLoader } from './GLTFLoader.js?v=5';

const loader = new GLTFLoader();
const url = path => new URL(path, import.meta.url).href;
const load = path => new Promise(resolve => loader.load(url(path), g => resolve(g.scene), undefined, () => resolve(null)));

// 재질이 어두워 기본 밝기에서 묻히지 않도록 색을 살짝 끌어올립니다.
function brighten(root, gain = 1.35) {
  const info = [];
  root.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = true; o.receiveShadow = true;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if (!m || !m.color || m.userData?.__hk2Bright) continue;
      // 환경맵이 없는 씬에서는 금속도(metalness)가 높으면 검게 보이므로 완전한 비금속으로 다룹니다.
      if ('metalness' in m) { m.metalness = 0; m.metalnessMap = null; }
      if ('roughness' in m) { m.roughness = Math.max(m.roughness ?? 0.8, 0.62); m.roughnessMap = null; }
      m.color.multiplyScalar(gain);
      if (m.map) {
        // 조명이 약한 무대 구석에서도 텍스처 색이 살아 있도록 약하게 자체 발광을 더합니다.
        m.emissiveMap = m.map;
        m.emissive.setRGB(1, 1, 1);
        m.emissiveIntensity = 0.38;
      } else if (m.emissive) {
        m.emissive.copy(m.color).multiplyScalar(0.12);
        m.emissiveIntensity = 0.7;
      }
      m.needsUpdate = true;
      info.push({metalness:m.metalness, roughness:m.roughness, color:m.color.toArray(), emissive:m.emissive.toArray(), emissiveIntensity:m.emissiveIntensity, map: m.map ? [m.map.image?.width, m.map.image?.height, !!m.map.image] : null});
      m.userData = { ...(m.userData || {}), __hk2Bright: true };
    }
  });
  return info;
}

function fitHeight(obj, height) {
  const box = new THREE.Box3().setFromObject(obj);
  const size = box.getSize(new THREE.Vector3());
  const s = size.y > 0 ? height / size.y : 1;
  obj.scale.setScalar(s);
  obj.updateMatrixWorld(true);
  const min = new THREE.Box3().setFromObject(obj).min;
  return -min.y;
}

function fallbackPodium(mat) {
  const g = new THREE.Group();
  const wood = mat(0x8a5a3b, .55), brass = mat(0xcaa56f, .35);
  const b = new THREE.Mesh(new THREE.BoxGeometry(.56, 1.0, .46), wood); b.position.y = .5;
  const t = new THREE.Mesh(new THREE.BoxGeometry(.78, .07, .6), brass); t.position.y = 1.03; t.rotation.x = -.15;
  g.add(b, t); g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}
function fallbackSpotlight(mat) {
  const g = new THREE.Group();
  const metal = mat(0x44444c, .4);
  const p = new THREE.Mesh(new THREE.CylinderGeometry(.07, .11, 1, 12), metal); p.position.y = .5;
  const h = new THREE.Mesh(new THREE.CylinderGeometry(.24, .3, .42, 16), metal); h.position.y = .82; h.rotation.x = .8;
  g.add(p, h); g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return g;
}
function fallbackChair(mat, colour = 0x24365e) {
  const g = new THREE.Group();
  const m = mat(colour, .62);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(.56, .1, .52), m); seat.position.y = .46;
  const back = new THREE.Mesh(new THREE.BoxGeometry(.56, .58, .1), m); back.position.set(0, .78, -.24);
  const leg = new THREE.Mesh(new THREE.CylinderGeometry(.035, .05, .42, 10), mat(0xb9a37c, .35)); leg.position.y = .21;
  g.add(seat, back, leg); g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

// GLB 한 벌을 여러 좌석에 InstancedMesh로 복제합니다.
function instanceGLB(gltfScene, transforms, { castShadow = false, tint = null } = {}) {
  gltfScene.updateMatrixWorld(true);
  const rootInverse = new THREE.Matrix4().copy(gltfScene.matrixWorld).invert();
  const group = new THREE.Group();
  const meshes = [];
  gltfScene.traverse(o => { if (o.isMesh) meshes.push(o); });
  const seatM = new THREE.Matrix4();
  for (const mesh of meshes) {
    const material = Array.isArray(mesh.material)
      ? mesh.material.map(m => m.clone())
      : mesh.material.clone();
    const list = Array.isArray(material) ? material : [material];
    for (const m of list) {
      if (tint && m.color) {
        // 원본 albedo를 유지하면서 네이비 계열이 더 또렷하게 보이도록 색을 보정합니다.
        m.color.multiply(new THREE.Color(tint[0], tint[1], tint[2]));
      }
      m.needsUpdate = true;
    }
    const inst = new THREE.InstancedMesh(mesh.geometry, material, transforms.length);
    const local = new THREE.Matrix4().multiplyMatrices(rootInverse, mesh.matrixWorld);
    const out = new THREE.Matrix4();
    transforms.forEach((t, i) => {
      seatM.compose(t.position, t.quaternion, t.scale);
      out.multiplyMatrices(seatM, local);
      inst.setMatrixAt(i, out);
    });
    inst.instanceMatrix.needsUpdate = true;
    inst.castShadow = castShadow;
    inst.receiveShadow = true;
    inst.frustumCulled = false;
    group.add(inst);
  }
  return group;
}

let mounted = false;

export async function mountHamkkeProps({ scene, seats, floorAt, centreZ, mat, isMobile = false }) {
  if (mounted) return;
  mounted = true;

  // ---------- 1) 강단 · 연설대 (podium.glb) ----------
  const podiumGLB = await load('./assets/podium.glb');
  const podium = podiumGLB || fallbackPodium(mat);
  const dbgPodium = brighten(podium, podiumGLB ? 1.9 : 1);
  const podiumScale = 1.2; // 연설대 높이 1.2m
  const podBaseY = fitHeight(podium, podiumScale);
  podium.position.set(-1.25, 0.12 + podBaseY, -14.55);
  podium.rotation.y = 0; // 모델 기본 정면(+Z)이 객석을 향함
  scene.add(podium);

  // 연설대 전용 따뜻한 스포트라이트
  const podiumSpot = new THREE.SpotLight(0xffe4b8, 170, 26, 0.36, 0.7, 2);
  podiumSpot.position.set(-1.25, 12.5, -8.5);
  podiumSpot.target.position.set(-1.25, 1.0, -14.55);
  scene.add(podiumSpot, podiumSpot.target);
  const podiumGlow = new THREE.PointLight(0xffd9a0, 22, 9, 2);
  podiumGlow.position.set(-1.25, 2.0, -12.6);
  scene.add(podiumGlow);

  // ---------- 2) 무대 조명 스탠드 (spotlight.glb) ----------
  const spotlightGLB = await load('./assets/spotlight.glb');
  const stands = [[-8.4, -14.25, 3.05, -0.34], [8.4, -14.25, 3.05, -0.34]];
  stands.forEach(([x, z, h, tilt], index) => {
    const stand = spotlightGLB ? spotlightGLB.clone(true) : fallbackSpotlight(mat);
    if (spotlightGLB) brighten(stand, 2.6);
    const baseY = fitHeight(stand, h);
    stand.position.set(x, 0.12 + baseY, z);
    // 무대 안쪽(연설대 방향)으로 살짝 돌립니다.
    stand.rotation.y = index === 0 ? 0.55 : -0.55;
    scene.add(stand);
    // 실제 빛줄기: 연설대 쪽을 향하는 부드러운 스포트
    const beam = new THREE.SpotLight(0xffdca6, 110, 20, 0.42, 0.75, 2);
    beam.position.set(x * 0.72, h + 0.1, z + 0.2);
    beam.target.position.set(x * 0.08, 0.8, -14.4);
    scene.add(beam, beam.target);
  });

  window.__hk2Props = { podium: {loaded: !!podiumGLB, mats: dbgPodium} };
  // ---------- 3) 객석 의자 (chair.glb) ----------
  // 모바일은 맨 앞 1개 단(10석), 데스크톱은 앞 2개 단(20석)을 고퀄 GLB 의자로 사용합니다.
  // 나머지 뒤쪽 단은 가벼운 클레이 의자(기존 finishChapel)가 그대로 담당합니다.
  const frontRows = isMobile ? [0] : [0, 1];
  const frontSeats = seats.filter(s => frontRows.includes(s.row));
  const chairGLB = await load('./assets/chair.glb');
  if (chairGLB) {
    const chairH = 0.96;
    const transforms = frontSeats.map(seat => {
      // GLB 의자는 정면이 +Z → 무대(centreZ)를 바라보도록 회전
      const yaw = Math.atan2(seat.x, seat.z - centreZ) + Math.PI;
      return {
        position: new THREE.Vector3(seat.x, floorAt(seat.x, seat.z), seat.z),
        quaternion: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0)),
        scale: new THREE.Vector3(chairH, chairH, chairH)
      };
    });
    // 앞 단은 그림자도 드리우고, 둘째 단은 성능을 위해 그림자 생략
    const row0 = transforms.filter((_, i) => frontSeats[i].row === 0);
    if (row0.length) {
      window.__hk2Props.chairLoaded = true;
    const front = instanceGLB(chairGLB, row0, { castShadow: true, tint: [1.35, 1.35, 1.45] });
      scene.add(front);
    }
    const rest = transforms.filter((_, i) => frontSeats[i].row !== 0);
    if (rest.length) {
      const back = instanceGLB(chairGLB, rest, { castShadow: false, tint: [1.35, 1.35, 1.45] });
      scene.add(back);
    }
  } else {
    // GLB 로드 실패 시 가벼운 대체 의자
    frontSeats.forEach(seat => {
      const chair = fallbackChair(mat);
      chair.position.set(seat.x, floorAt(seat.x, seat.z), seat.z);
      chair.rotation.y = Math.atan2(seat.x, seat.z - centreZ) + Math.PI;
      chair.scale.setScalar(0.98);
      scene.add(chair);
    });
  }
}
