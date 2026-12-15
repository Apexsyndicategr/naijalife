/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as THREE from 'three';
import { ActiveWorldEncounterNode, StreetEncounterCategory } from '../../types/streetEncounters';

export interface StreetEncounter3DHandle {
  group: THREE.Group;
  hitMeshes: THREE.Object3D[];
  update: (elapsed: number, nightFactor: number) => void;
  dispose: () => void;
}

interface AnimatedUnit {
  category: StreetEncounterCategory;
  root: THREE.Group;
  baseY: number;
  npcGroup: THREE.Group;
  secondaryGroup?: THREE.Group;
  propMeshes: THREE.Object3D[];
  ringMesh: THREE.Mesh;
  beaconLeft?: THREE.Mesh;
  beaconRight?: THREE.Mesh;
  ballMesh?: THREE.Mesh;
  smokeMeshes?: THREE.Mesh[];
  phaseOffset: number;
}

export function getEncounterPinAccent(category: StreetEncounterCategory): {
  emoji: string;
  borderHex: string;
  bgClass: string;
  glowRgba: string;
} {
  switch (category) {
    case 'agbero':
      return {
        emoji: '🛑',
        borderHex: '#f59e0b',
        bgClass: 'bg-amber-950/95 text-amber-200',
        glowRgba: 'rgba(245,158,11,0.55)',
      };
    case 'mechanic':
      return {
        emoji: '🔧',
        borderHex: '#38bdf8',
        bgClass: 'bg-sky-950/95 text-sky-200',
        glowRgba: 'rgba(56,189,248,0.55)',
      };
    case 'hawker':
      return {
        emoji: '🧺',
        borderHex: '#fb7185',
        bgClass: 'bg-rose-950/95 text-rose-200',
        glowRgba: 'rgba(251,113,133,0.55)',
      };
    case 'police':
      return {
        emoji: '🚓',
        borderHex: '#60a5fa',
        bgClass: 'bg-slate-950/95 text-sky-200',
        glowRgba: 'rgba(59,130,246,0.65)',
      };
    case 'football':
      return {
        emoji: '⚽',
        borderHex: '#4ade80',
        bgClass: 'bg-emerald-950/95 text-emerald-200',
        glowRgba: 'rgba(74,222,128,0.6)',
      };
    case 'transport':
      return {
        emoji: '🚌',
        borderHex: '#facc15',
        bgClass: 'bg-yellow-950/95 text-yellow-200',
        glowRgba: 'rgba(250,204,21,0.55)',
      };
    case 'event':
      return {
        emoji: '🎶',
        borderHex: '#c084fc',
        bgClass: 'bg-purple-950/95 text-purple-200',
        glowRgba: 'rgba(192,132,252,0.6)',
      };
    case 'emergency':
      return {
        emoji: '🚨',
        borderHex: '#f87171',
        bgClass: 'bg-red-950/95 text-red-200',
        glowRgba: 'rgba(248,113,113,0.6)',
      };
    default:
      return {
        emoji: '💬',
        borderHex: '#34d399',
        bgClass: 'bg-teal-950/95 text-teal-200',
        glowRgba: 'rgba(52,211,153,0.55)',
      };
  }
}

export function buildStreetEncounter3DLayer(params: {
  encounters: ActiveWorldEncounterNode[];
  reduceShadows: boolean;
}): StreetEncounter3DHandle {
  const rootGroup = new THREE.Group();
  const hitMeshes: THREE.Object3D[] = [];
  const units: AnimatedUnit[] = [];
  const ownedDisposables: { dispose: () => void }[] = [];

  // Shared lightweight geometries (disposed cleanly when layer unmounts/rebuilds)
  const headGeo = new THREE.SphereGeometry(0.42, 10, 8);
  const torsoGeo = new THREE.CylinderGeometry(0.36, 0.44, 1.15, 8);
  const legGeo = new THREE.CylinderGeometry(0.14, 0.13, 0.72, 6);
  const coneGeo = new THREE.ConeGeometry(0.34, 0.85, 8);
  const carBodyGeo = new THREE.BoxGeometry(2.6, 0.9, 4.4);
  const carCabinGeo = new THREE.BoxGeometry(2.2, 0.75, 2.3);
  const hoodGeo = new THREE.BoxGeometry(2.3, 0.12, 1.5);
  const wheelGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.25, 10);
  const ringGeo = new THREE.RingGeometry(2.6, 3.2, 24);
  const beaconGeo = new THREE.BoxGeometry(0.45, 0.22, 0.35);
  const smokeGeo = new THREE.SphereGeometry(0.32, 8, 6);
  const umbrellaGeo = new THREE.ConeGeometry(1.85, 0.85, 8);
  const poleGeo = new THREE.CylinderGeometry(0.08, 0.08, 2.4, 6);
  const crateGeo = new THREE.BoxGeometry(1.5, 0.65, 1.0);
  const ballGeo = new THREE.SphereGeometry(0.36, 10, 8);
  const pitchGoalGeo = new THREE.BoxGeometry(2.6, 1.3, 0.14);
  const hitCylGeo = new THREE.CylinderGeometry(4.2, 4.2, 5.2, 12);

  ownedDisposables.push(
    headGeo,
    torsoGeo,
    legGeo,
    coneGeo,
    carBodyGeo,
    carCabinGeo,
    hoodGeo,
    wheelGeo,
    ringGeo,
    beaconGeo,
    smokeGeo,
    umbrellaGeo,
    poleGeo,
    crateGeo,
    ballGeo,
    pitchGoalGeo,
    hitCylGeo
  );

  const skinMat = new THREE.MeshStandardMaterial({ color: 0x6b3e26, roughness: 0.72 });
  const skinMatLight = new THREE.MeshStandardMaterial({ color: 0x8d5524, roughness: 0.72 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.85 });
  const coneMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.65 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.9 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.25, metalness: 0.5 });
  const smokeMat = new THREE.MeshStandardMaterial({
    color: 0xe5e7eb,
    transparent: true,
    opacity: 0.55,
    roughness: 1,
  });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.6 });
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  ownedDisposables.push(skinMat, skinMatLight, pantsMat, coneMat, tireMat, glassMat, smokeMat, whiteMat, hitMat);

  function createPersonMesh(shirtColor: number, accentColor: number, isLightSkin = false): THREE.Group {
    const g = new THREE.Group();
    const shirtMat = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.7 });
    const accentMat = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.6 });
    ownedDisposables.push(shirtMat, accentMat);

    const legL = new THREE.Mesh(legGeo, pantsMat);
    legL.position.set(-0.18, 0.36, 0);
    const legR = new THREE.Mesh(legGeo, pantsMat);
    legR.position.set(0.18, 0.36, 0);
    const torso = new THREE.Mesh(torsoGeo, shirtMat);
    torso.position.y = 1.28;
    torso.castShadow = !params.reduceShadows;
    const head = new THREE.Mesh(headGeo, isLightSkin ? skinMatLight : skinMat);
    head.position.y = 2.15;
    head.castShadow = !params.reduceShadows;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.43, 0.43, 0.16, 8), accentMat);
    cap.position.y = 2.48;
    ownedDisposables.push(cap.geometry);

    g.add(legL, legR, torso, head, cap);
    return g;
  }

  function createCarMesh(bodyHex: number, openHood = false): THREE.Group {
    const car = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: bodyHex, roughness: 0.45, metalness: 0.25 });
    ownedDisposables.push(bodyMat);

    const body = new THREE.Mesh(carBodyGeo, bodyMat);
    body.position.y = 0.68;
    body.castShadow = !params.reduceShadows;
    const cabin = new THREE.Mesh(carCabinGeo, glassMat);
    cabin.position.set(0, 1.42, -0.25);
    car.add(body, cabin);

    if (openHood) {
      const hood = new THREE.Mesh(hoodGeo, bodyMat);
      hood.position.set(0, 1.38, 1.6);
      hood.rotation.x = -0.68;
      car.add(hood);
    }

    const wheelOffsets = [
      [-1.3, 0.38, 1.35],
      [1.3, 0.38, 1.35],
      [-1.3, 0.38, -1.35],
      [1.3, 0.38, -1.35],
    ];
    for (const [wx, wy, wz] of wheelOffsets) {
      const w = new THREE.Mesh(wheelGeo, tireMat);
      w.rotation.z = Math.PI / 2;
      w.position.set(wx, wy, wz);
      car.add(w);
    }
    return car;
  }

  params.encounters.forEach((enc, idx) => {
    const unitGroup = new THREE.Group();
    unitGroup.position.set(enc.worldX, 0.08, enc.worldZ);

    const accent = getEncounterPinAccent(enc.category);
    const ringMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(accent.borderHex),
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.65,
    });
    ownedDisposables.push(ringMat);
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.y = 0.08;
    unitGroup.add(ringMesh);

    const npc = createPersonMesh(enc.npcShirtHex, enc.npcAccentHex, enc.isCanada);
    npc.position.set(-1.3, 0, 1.1);
    unitGroup.add(npc);

    const propMeshes: THREE.Object3D[] = [];
    let secondaryGroup: THREE.Group | undefined;
    let beaconLeft: THREE.Mesh | undefined;
    let beaconRight: THREE.Mesh | undefined;
    let ballMesh: THREE.Mesh | undefined;
    let smokeMeshes: THREE.Mesh[] | undefined;

    if (enc.category === 'agbero') {
      const buddy = createPersonMesh(0x9a3412, 0xfef08a, false);
      buddy.position.set(1.5, 0, -0.8);
      unitGroup.add(buddy);
      secondaryGroup = buddy;

      const cone1 = new THREE.Mesh(coneGeo, coneMat);
      cone1.position.set(0.2, 0.42, 1.6);
      const cone2 = new THREE.Mesh(coneGeo, coneMat);
      cone2.position.set(1.9, 0.42, 1.6);
      unitGroup.add(cone1, cone2);
      propMeshes.push(cone1, cone2);
    } else if (enc.category === 'mechanic' || enc.category === 'emergency') {
      const car = createCarMesh(enc.category === 'mechanic' ? 0x3b82f6 : 0xb91c1c, true);
      car.position.set(0.9, 0, -0.4);
      car.rotation.y = 0.28;
      unitGroup.add(car);
      propMeshes.push(car);

      const cone = new THREE.Mesh(coneGeo, coneMat);
      cone.position.set(-1.8, 0.42, -1.7);
      unitGroup.add(cone);

      smokeMeshes = [];
      for (let s = 0; s < 3; s++) {
        const sm = new THREE.Mesh(smokeGeo, smokeMat);
        sm.position.set(1.1 + s * 0.15, 1.5 + s * 0.55, 1.2);
        unitGroup.add(sm);
        smokeMeshes.push(sm);
      }
    } else if (enc.category === 'police') {
      const patrol = createCarMesh(0x0f172a, false);
      patrol.position.set(1.1, 0, -0.3);
      patrol.rotation.y = -0.35;
      unitGroup.add(patrol);

      const redMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 1.5 });
      const blueMat = new THREE.MeshStandardMaterial({ color: 0x3b82f6, emissive: 0x3b82f6, emissiveIntensity: 1.5 });
      ownedDisposables.push(redMat, blueMat);

      beaconLeft = new THREE.Mesh(beaconGeo, redMat);
      beaconLeft.position.set(0.85, 1.9, -0.45);
      beaconRight = new THREE.Mesh(beaconGeo, blueMat);
      beaconRight.position.set(1.38, 1.9, -0.45);
      unitGroup.add(beaconLeft, beaconRight);

      const cone = new THREE.Mesh(coneGeo, coneMat);
      cone.position.set(-1.7, 0.42, 1.6);
      unitGroup.add(cone);
    } else if (enc.category === 'hawker') {
      const umbrellaMat = new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.6 });
      const trayMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.7 });
      ownedDisposables.push(umbrellaMat, trayMat);

      const pole = new THREE.Mesh(poleGeo, whiteMat);
      pole.position.set(0.8, 1.2, 0.2);
      const canopy = new THREE.Mesh(umbrellaGeo, umbrellaMat);
      canopy.position.set(0.8, 2.6, 0.2);
      const table = new THREE.Mesh(crateGeo, trayMat);
      table.position.set(0.8, 0.45, 0.9);
      unitGroup.add(pole, canopy, table);
      propMeshes.push(canopy);
    } else if (enc.category === 'football') {
      const goal = new THREE.Mesh(pitchGoalGeo, whiteMat);
      goal.position.set(0, 0.65, -2.5);
      unitGroup.add(goal);

      const rival = createPersonMesh(0x2563eb, 0xffffff, false);
      rival.position.set(1.5, 0, -0.6);
      unitGroup.add(rival);
      secondaryGroup = rival;

      ballMesh = new THREE.Mesh(ballGeo, whiteMat);
      ballMesh.position.set(0.1, 0.36, 0.2);
      unitGroup.add(ballMesh);
    } else if (enc.category === 'transport') {
      const busMat = new THREE.MeshStandardMaterial({
        color: enc.isCanada ? 0xdc2626 : 0xfacc15,
        roughness: 0.5,
      });
      ownedDisposables.push(busMat);
      const bus = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.9, 5.1), busMat);
      bus.position.set(1.2, 1.1, -0.4);
      bus.rotation.y = 0.15;
      ownedDisposables.push(bus.geometry);
      unitGroup.add(bus);
      propMeshes.push(bus);
    } else if (enc.category === 'event') {
      const stageMat = new THREE.MeshStandardMaterial({ color: 0x7e22ce, roughness: 0.55 });
      const spkMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.7 });
      ownedDisposables.push(stageMat, spkMat);

      const stage = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.45, 2.4), stageMat);
      stage.position.set(0.8, 0.22, -0.6);
      const spk1 = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.4, 0.75), spkMat);
      spk1.position.set(-0.6, 1.0, -0.6);
      const spk2 = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.4, 0.75), spkMat);
      spk2.position.set(2.2, 1.0, -0.6);
      ownedDisposables.push(stage.geometry, spk1.geometry, spk2.geometry);
      unitGroup.add(stage, spk1, spk2);
      propMeshes.push(spk1, spk2);
    } else {
      const friendNpc = createPersonMesh(0x0ea5e9, 0xfef08a, enc.isCanada);
      friendNpc.position.set(1.2, 0, -0.4);
      unitGroup.add(friendNpc);
      secondaryGroup = friendNpc;
    }

    // Raycast Hit Cylinder
    const hitMesh = new THREE.Mesh(hitCylGeo, hitMat);
    hitMesh.position.set(0, 2.4, 0);
    hitMesh.userData = {
      encounterId: enc.instanceId,
      encounter: enc,
    };
    unitGroup.add(hitMesh);
    hitMeshes.push(hitMesh);

    rootGroup.add(unitGroup);
    units.push({
      category: enc.category,
      root: unitGroup,
      baseY: 0.08,
      npcGroup: npc,
      secondaryGroup,
      propMeshes,
      ringMesh,
      beaconLeft,
      beaconRight,
      ballMesh,
      smokeMeshes,
      phaseOffset: idx * 1.37,
    });
  });

  const update = (elapsed: number, nightFactor: number) => {
    for (let i = 0; i < units.length; i++) {
      const u = units[i];
      const t = elapsed + u.phaseOffset;

      // Subtle pulse on ground aura ring
      const pulse = 1 + Math.sin(t * 3.1) * 0.08;
      u.ringMesh.scale.set(pulse, pulse, 1);

      // Gentle alive NPC idle sway / hop
      u.npcGroup.position.y = Math.abs(Math.sin(t * 3.8)) * 0.14;
      u.npcGroup.rotation.y = Math.sin(t * 1.9) * 0.32;

      if (u.secondaryGroup) {
        u.secondaryGroup.position.y = Math.abs(Math.cos(t * 3.4)) * 0.12;
        u.secondaryGroup.rotation.y = -Math.sin(t * 1.7) * 0.35;
      }

      // Alternating patrol siren beacons
      if (u.beaconLeft && u.beaconRight) {
        const flashA = Math.sin(elapsed * 11) > 0;
        const leftMat = u.beaconLeft.material as THREE.MeshStandardMaterial;
        const rightMat = u.beaconRight.material as THREE.MeshStandardMaterial;
        const boost = 1.1 + nightFactor * 1.4;
        leftMat.emissiveIntensity = flashA ? boost * 1.8 : 0.2;
        rightMat.emissiveIntensity = flashA ? 0.2 : boost * 1.8;
      }

      // Bouncing football
      if (u.ballMesh) {
        u.ballMesh.position.y = 0.36 + Math.abs(Math.sin(t * 5.2)) * 0.65;
        u.ballMesh.position.x = Math.sin(t * 2.1) * 0.7;
      }

      // Rising radiator smoke puffs
      if (u.smokeMeshes) {
        for (let s = 0; s < u.smokeMeshes.length; s++) {
          const sm = u.smokeMeshes[s];
          const cycle = (t * 0.7 + s * 0.33) % 1;
          sm.position.y = 1.35 + cycle * 2.1;
          const sc = 0.6 + cycle * 0.9;
          sm.scale.set(sc, sc, sc);
        }
      }

      // Bass speaker pulse on street events
      if (u.category === 'event' && u.propMeshes.length >= 2) {
        const beat = 1 + Math.abs(Math.sin(t * 7.5)) * 0.14;
        u.propMeshes[0].scale.set(beat, beat, beat);
        u.propMeshes[1].scale.set(beat, beat, beat);
      }
    }
  };

  const dispose = () => {
    for (const d of ownedDisposables) {
      d.dispose();
    }
  };

  return {
    group: rootGroup,
    hitMeshes,
    update,
    dispose,
  };
}
