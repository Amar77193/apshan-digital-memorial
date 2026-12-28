import * as THREE from 'three';
import {
  CANDLE_TERRACE_BENCHES,
  PARK_BENCHES,
  PARK_BRIDGES,
  PARK_PATHS,
  PARK_ZONES,
  isPointInCreek,
  isPointInLake,
  isPointOnBridge,
  type ParkBenchDef,
  type ParkZoneId,
} from './parkLayout';
import type { FootstepSurface } from './parkEnvironmentAudio';

export interface ArticulatedAvatarRig {
  root: THREE.Group;
  hips: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftShin: THREE.Group;
  rightShin: THREE.Group;
}

export interface AvatarAnimState {
  speed: number;
  walkPhase: number;
  turnRate: number;
  slope: number;
  timeSec: number;
  isSeated: boolean;
  reducedMotion: boolean;
}

/** Calm, understated articulated visitor figure (~1.72m tall, bottom-center pivot y=0). */
export function buildArticulatedVisitorAvatar(): ArticulatedAvatarRig {
  const root = new THREE.Group();
  root.name = 'visitor-avatar';

  const coatMat = new THREE.MeshStandardMaterial({ color: '#4B524A', roughness: 0.88, metalness: 0.04 });
  const trousersMat = new THREE.MeshStandardMaterial({ color: '#3A3936', roughness: 0.9, metalness: 0.03 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: '#282522', roughness: 0.82 });
  const skinMat = new THREE.MeshStandardMaterial({ color: '#C8A88D', roughness: 0.78 });
  const hairMat = new THREE.MeshStandardMaterial({ color: '#2E2A26', roughness: 0.92 });
  const collarMat = new THREE.MeshStandardMaterial({ color: '#E3DDD2', roughness: 0.86 });

  const hips = new THREE.Group();
  hips.position.y = 0.88;
  root.add(hips);

  // Pelvis block
  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.18), coatMat);
  pelvis.castShadow = true;
  hips.add(pelvis);

  // Torso group pivoting at waist
  const torso = new THREE.Group();
  torso.position.y = 0.07;
  hips.add(torso);

  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.48, 0.2), coatMat);
  chest.position.y = 0.24;
  chest.castShadow = true;
  torso.add(chest);

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.11, 0.06, 10), collarMat);
  collar.position.y = 0.5;
  torso.add(collar);

  // Head
  const head = new THREE.Group();
  head.position.y = 0.54;
  torso.add(head);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.115, 14, 12), skinMat);
  cranium.position.y = 0.11;
  cranium.scale.set(0.95, 1.08, 0.98);
  cranium.castShadow = true;
  head.add(cranium);

  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.119, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
    hairMat,
  );
  hair.position.set(0, 0.125, -0.01);
  head.add(hair);

  // Arms
  const makeArm = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.23, 0.44, 0);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.044, 0.52, 8), coatMat);
    upper.position.y = -0.25;
    upper.castShadow = true;
    pivot.add(upper);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), skinMat);
    hand.position.y = -0.53;
    pivot.add(hand);
    torso.add(pivot);
    return pivot;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  // Legs with knee bend
  const makeLeg = (side: -1 | 1) => {
    const hipPivot = new THREE.Group();
    hipPivot.position.set(side * 0.095, -0.04, 0);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.058, 0.42, 8), trousersMat);
    thigh.position.y = -0.21;
    thigh.castShadow = true;
    hipPivot.add(thigh);

    const shinPivot = new THREE.Group();
    shinPivot.position.y = -0.42;
    hipPivot.add(shinPivot);

    const calf = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.046, 0.39, 8), trousersMat);
    calf.position.y = -0.195;
    calf.castShadow = true;
    shinPivot.add(calf);

    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.065, 0.2), shoeMat);
    shoe.position.set(0, -0.41, 0.04);
    shoe.castShadow = true;
    shinPivot.add(shoe);

    hips.add(hipPivot);
    return { hipPivot, shinPivot };
  };
  const leftLegObj = makeLeg(-1);
  const rightLegObj = makeLeg(1);

  return {
    root,
    hips,
    torso,
    head,
    leftArm,
    rightArm,
    leftLeg: leftLegObj.hipPivot,
    rightLeg: rightLegObj.hipPivot,
    leftShin: leftLegObj.shinPivot,
    rightShin: rightLegObj.shinPivot,
  };
}

export function updateAvatarAnimation(rig: ArticulatedAvatarRig, state: AvatarAnimState): void {
  const { speed, walkPhase, turnRate, slope, timeSec, isSeated, reducedMotion } = state;

  if (isSeated) {
    // Natural calm resting seated pose
    rig.hips.position.y = THREE.MathUtils.lerp(rig.hips.position.y, 0.5, 0.2);
    rig.torso.rotation.x = THREE.MathUtils.lerp(rig.torso.rotation.x, 0.05, 0.2);
    rig.torso.rotation.z = THREE.MathUtils.lerp(rig.torso.rotation.z, 0, 0.2);
    rig.leftLeg.rotation.x = THREE.MathUtils.lerp(rig.leftLeg.rotation.x, -1.42, 0.2);
    rig.rightLeg.rotation.x = THREE.MathUtils.lerp(rig.rightLeg.rotation.x, -1.42, 0.2);
    rig.leftShin.rotation.x = THREE.MathUtils.lerp(rig.leftShin.rotation.x, 1.38, 0.2);
    rig.rightShin.rotation.x = THREE.MathUtils.lerp(rig.rightShin.rotation.x, 1.38, 0.2);
    rig.leftArm.rotation.x = THREE.MathUtils.lerp(rig.leftArm.rotation.x, -0.45, 0.2);
    rig.rightArm.rotation.x = THREE.MathUtils.lerp(rig.rightArm.rotation.x, -0.45, 0.2);
    rig.leftArm.rotation.z = 0.08;
    rig.rightArm.rotation.z = -0.08;
    if (!reducedMotion) {
      rig.torso.position.y = 0.07 + Math.sin(timeSec * 1.45) * 0.004;
      rig.head.rotation.y = Math.sin(timeSec * 0.4) * 0.08;
    }
    return;
  }

  const moveFactor = Math.max(0, Math.min(1, speed / 1.6));
  const briskFactor = Math.max(0, Math.min(1, (speed - 1.6) / 2.2));
  const strideAmp = reducedMotion ? 0 : (0.42 + briskFactor * 0.26) * moveFactor;
  const s = Math.sin(walkPhase);
  const bob = reducedMotion ? 0 : Math.abs(Math.cos(walkPhase)) * (0.022 + briskFactor * 0.015) * moveFactor;
  const breath = reducedMotion ? 0 : Math.sin(timeSec * 1.7) * 0.005 * (1 - moveFactor * 0.5);

  rig.hips.position.y = THREE.MathUtils.lerp(rig.hips.position.y, 0.88 - bob * 0.6 + bob, 0.35);
  rig.torso.position.y = 0.07 + breath;

  // Forward lean with brisk pace / uphill slope, subtle roll on turns
  const targetLeanX = moveFactor * (0.035 + briskFactor * 0.08) + Math.max(-0.08, Math.min(0.12, slope * 0.22));
  const targetRollZ = Math.max(-0.1, Math.min(0.1, -turnRate * 0.045));
  rig.torso.rotation.x = THREE.MathUtils.lerp(rig.torso.rotation.x, targetLeanX, 0.18);
  rig.torso.rotation.z = THREE.MathUtils.lerp(rig.torso.rotation.z, targetRollZ, 0.18);
  rig.torso.rotation.y = reducedMotion ? 0 : -s * 0.055 * moveFactor;

  rig.leftLeg.rotation.x = s * strideAmp;
  rig.rightLeg.rotation.x = -s * strideAmp;

  // Natural knee flexion during swing phase
  rig.leftShin.rotation.x = Math.max(0, -s) * (0.48 + briskFactor * 0.28) * moveFactor;
  rig.rightShin.rotation.x = Math.max(0, s) * (0.48 + briskFactor * 0.28) * moveFactor;

  // Opposite subtle arm swing
  rig.leftArm.rotation.x = -s * strideAmp * 0.72;
  rig.rightArm.rotation.x = s * strideAmp * 0.72;
  rig.leftArm.rotation.z = 0.06;
  rig.rightArm.rotation.z = -0.06;
  rig.head.rotation.y = THREE.MathUtils.lerp(rig.head.rotation.y, 0, 0.12);
}

const ALL_BENCHES: ParkBenchDef[] = [...PARK_BENCHES, ...CANDLE_TERRACE_BENCHES];

export function findNearbyBench(x: number, z: number, maxDist = 2.6): ParkBenchDef | null {
  let best: ParkBenchDef | null = null;
  let bestD = maxDist;
  for (let i = 0; i < ALL_BENCHES.length; i += 1) {
    const b = ALL_BENCHES[i];
    const d = Math.hypot(b.x - x, b.z - z);
    if (d < bestD) {
      bestD = d;
      best = b;
    }
  }
  return best;
}

export function getBenchById(id: string): ParkBenchDef | null {
  return ALL_BENCHES.find((b) => b.id === id) || null;
}

/** Determine realistic footstep material sound beneath visitor feet. */
export function detectFootstepSurface(x: number, z: number): FootstepSurface {
  if (isPointOnBridge(x, z, 0.2)) return 'wood';
  // Check closest path within halfWidth + margin
  for (let i = 0; i < PARK_PATHS.length; i += 1) {
    const path = PARK_PATHS[i];
    const pts = path.points;
    const hw = path.halfWidth + 0.35;
    const hw2 = hw * hw;
    for (let j = 1; j < pts.length; j += 1) {
      const ax = pts[j - 1].x;
      const az = pts[j - 1].z;
      const bx = pts[j].x;
      const bz = pts[j].z;
      const vx = bx - ax;
      const vz = bz - az;
      const l2 = vx * vx + vz * vz;
      const t = l2 > 1e-6 ? Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / l2)) : 0;
      const dx = x - (ax + vx * t);
      const dz = z - (az + vz * t);
      if (dx * dx + dz * dz <= hw2) {
        return path.material === 'stone' ? 'stone' : 'gravel';
      }
    }
  }
  return 'grass';
}

interface NavNode {
  x: number;
  z: number;
  edges: { to: number; w: number }[];
}

let cachedNavGraph: NavNode[] | null = null;

function edgeCrossesWaterWithoutBridge(ax: number, az: number, bx: number, bz: number): boolean {
  const steps = 6;
  for (let i = 1; i < steps; i += 1) {
    const t = i / steps;
    const px = ax + (bx - ax) * t;
    const pz = az + (bz - az) * t;
    if ((isPointInLake(px, pz, -0.2) || isPointInCreek(px, pz, -0.2)) && !isPointOnBridge(px, pz, 0.8)) {
      return true;
    }
  }
  return false;
}

function getNavGraph(): NavNode[] {
  if (cachedNavGraph) return cachedNavGraph;
  const nodes: NavNode[] = [];
  const addNode = (x: number, z: number) => {
    const idx = nodes.length;
    nodes.push({ x, z, edges: [] });
    return idx;
  };
  const connect = (a: number, b: number) => {
    const w = Math.hypot(nodes[a].x - nodes[b].x, nodes[a].z - nodes[b].z);
    nodes[a].edges.push({ to: b, w });
    nodes[b].edges.push({ to: a, w });
  };

  // Sample path polylines (every ~9m) and keep consecutive edges
  for (const path of PARK_PATHS) {
    const pts = path.points;
    if (pts.length < 2) continue;
    let prevIdx = addNode(pts[0].x, pts[0].z);
    const firstIdx = prevIdx;
    let lastPos = pts[0];
    for (let i = 1; i < pts.length; i += 1) {
      const p = pts[i];
      if (Math.hypot(p.x - lastPos.x, p.z - lastPos.z) >= 8.5 || i === pts.length - 1) {
        const curIdx = addNode(p.x, p.z);
        connect(prevIdx, curIdx);
        prevIdx = curIdx;
        lastPos = p;
      }
    }
    if (path.closed) connect(prevIdx, firstIdx);
  }

  // Add bridge deck endpoints & centers so paths link cleanly over water
  for (const b of PARK_BRIDGES) {
    const c = Math.cos(b.rotationY);
    const s = Math.sin(b.rotationY);
    const off = b.length * 0.55;
    const n1 = addNode(b.x + off * c, b.z - off * s);
    const nMid = addNode(b.x, b.z);
    const n2 = addNode(b.x - off * c, b.z + off * s);
    connect(n1, nMid);
    connect(nMid, n2);
  }

  // Cross-link close path intersections across non-water gaps
  const linkRadius = 11.5;
  const linkR2 = linkRadius * linkRadius;
  for (let i = 0; i < nodes.length; i += 1) {
    for (let j = i + 1; j < nodes.length; j += 1) {
      const dx = nodes[i].x - nodes[j].x;
      const dz = nodes[i].z - nodes[j].z;
      const d2 = dx * dx + dz * dz;
      if (d2 > 0.5 && d2 <= linkR2) {
        if (!edgeCrossesWaterWithoutBridge(nodes[i].x, nodes[i].z, nodes[j].x, nodes[j].z)) {
          const w = Math.sqrt(d2);
          nodes[i].edges.push({ to: j, w: w * 1.05 });
          nodes[j].edges.push({ to: i, w: w * 1.05 });
        }
      }
    }
  }

  cachedNavGraph = nodes;
  return nodes;
}

export interface DestinationRoute {
  waypoints: { x: number; z: number }[];
  totalDistanceM: number;
  targetZone: ParkZoneId;
}

/** Build a real walkable multi-waypoint route along existing paths & bridges. */
export function buildDestinationRoute(
  fromX: number,
  fromZ: number,
  targetZoneId: ParkZoneId,
): DestinationRoute {
  const zone = PARK_ZONES.find((z) => z.id === targetZoneId);
  if (!zone) {
    return { waypoints: [{ x: fromX, z: fromZ }], totalDistanceM: 0, targetZone: targetZoneId };
  }
  const toX = zone.spawn.x;
  const toZ = zone.spawn.z;

  const nodes = getNavGraph();
  const findNearest = (x: number, z: number) => {
    let best = 0;
    let bestD2 = Infinity;
    for (let i = 0; i < nodes.length; i += 1) {
      const d2 = (nodes[i].x - x) ** 2 + (nodes[i].z - z) ** 2;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = i;
      }
    }
    return best;
  };

  const startIdx = findNearest(fromX, fromZ);
  const goalIdx = findNearest(toX, toZ);

  // Dijkstra shortest path
  const n = nodes.length;
  const dist = new Float64Array(n).fill(Infinity);
  const prev = new Int32Array(n).fill(-1);
  const visited = new Uint8Array(n);
  dist[startIdx] = 0;

  for (let iter = 0; iter < n; iter += 1) {
    let u = -1;
    let bestD = Infinity;
    for (let i = 0; i < n; i += 1) {
      if (!visited[i] && dist[i] < bestD) {
        bestD = dist[i];
        u = i;
      }
    }
    if (u === -1 || u === goalIdx) break;
    visited[u] = 1;
    const edges = nodes[u].edges;
    for (let e = 0; e < edges.length; e += 1) {
      const { to, w } = edges[e];
      const nd = dist[u] + w;
      if (nd < dist[to]) {
        dist[to] = nd;
        prev[to] = u;
      }
    }
  }

  const waypoints: { x: number; z: number }[] = [{ x: fromX, z: fromZ }];
  if (dist[goalIdx] < Infinity) {
    const rev: number[] = [];
    let cur = goalIdx;
    while (cur !== -1) {
      rev.push(cur);
      if (cur === startIdx) break;
      cur = prev[cur];
    }
    for (let i = rev.length - 1; i >= 0; i -= 1) {
      waypoints.push({ x: nodes[rev[i]].x, z: nodes[rev[i]].z });
    }
  }
  waypoints.push({ x: toX, z: toZ });

  // Measure total route length
  let totalDistanceM = 0;
  for (let i = 1; i < waypoints.length; i += 1) {
    totalDistanceM += Math.hypot(waypoints[i].x - waypoints[i - 1].x, waypoints[i].z - waypoints[i - 1].z);
  }

  return { waypoints, totalDistanceM: Math.round(totalDistanceM), targetZone: targetZoneId };
}
