/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { CharacterAvatar } from '../../types/game';
import { createRiggedAvatar3D } from '../avatar3d/riggedAvatarBuilder';
import { InteractivePropSpec, InteriorSceneBlueprint } from './interiorLayouts';

export interface Interior3DCanvasProps {
  blueprint: InteriorSceneBlueprint;
  avatar: CharacterAvatar;
  lightsOn: boolean;
  isDecorateMode?: boolean;
  selectedCustomId?: string | null;
  onSelectCustomProp?: (propId: string) => void;
  onMoveCustomProp?: (propId: string, nextX: number, nextZ: number) => void;
  onTriggerInteraction: (prop: InteractivePropSpec) => void;
}

function createPropMesh(spec: InteractivePropSpec, accentHex: number): THREE.Group {
  const g = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.55, metalness: 0.12 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.7 });
  const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x3b2314, roughness: 0.62 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.4, metalness: 0.25 });
  const glossyBlackMat = new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.14, metalness: 0.4 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.18, metalness: 0.88 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.22, metalness: 0.85 });
  const brightMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.32 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.15, metalness: 0.5, transparent: true, opacity: 0.72 });

  const finalize = () => {
    g.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
    return g;
  };

  // Bespoke 3D geometry for all 25 Buy-Mode furniture items
  const fid = spec.furnitureId;
  if (fid === 'liv_ps5_disc') {
    // Sleek walnut & obsidian media stand
    const stand = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.46, 0.56), darkWoodMat);
    stand.position.y = 0.23;
    const standTop = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.05, 0.6), glossyBlackMat);
    standTop.position.y = 0.48;
    // PS5 circular black base stand
    const psBase = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.17, 0.03, 20), glossyBlackMat);
    psBase.position.set(-0.34, 0.52, 0);
    // Glossy black central core
    const psCore = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.52, 0.34), glossyBlackMat);
    psCore.position.set(-0.34, 0.79, 0);
    // Iconic sculpted white outer plates + Disc Drive bulge on right face
    const plateL = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.55, 0.36), brightMat);
    plateL.position.set(-0.41, 0.8, 0);
    const plateR = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.55, 0.36), brightMat);
    plateR.position.set(-0.265, 0.8, 0.01);
    const discDrive = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.035, 16), brightMat);
    discDrive.rotation.z = Math.PI / 2;
    discDrive.position.set(-0.24, 0.66, 0.04);
    // Dual glowing PS5 Cobalt-Blue LED light strips
    const psGlowMat = new THREE.MeshStandardMaterial({ color: 0x3b82f6, emissive: 0x2563eb, emissiveIntensity: 1.4 });
    const stripL = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.46, 0.025), psGlowMat);
    stripL.position.set(-0.39, 0.81, 0.165);
    const stripR = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.46, 0.025), psGlowMat);
    stripR.position.set(-0.29, 0.81, 0.165);
    // Two DualSense Wireless Controllers resting beside the console
    const addDualSense = (cx: number, cz: number, rot: number) => {
      const ctrl = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.035, 0.095), brightMat);
      const gripL = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.035, 0.11), brightMat);
      gripL.position.set(-0.07, -0.005, 0.035);
      gripL.rotation.y = 0.25;
      const gripR = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.035, 0.11), brightMat);
      gripR.position.set(0.07, -0.005, 0.035);
      gripR.rotation.y = -0.25;
      const touchpad = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.038, 0.045), darkMat);
      touchpad.position.set(0, 0.005, -0.01);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.01, 0.01), psGlowMat);
      bar.position.set(0, 0.022, -0.035);
      ctrl.add(body, gripL, gripR, touchpad, bar);
      ctrl.position.set(cx, 0.525, cz);
      ctrl.rotation.y = rot;
      return ctrl;
    };
    // Companion 4K Gaming Display mounted behind console
    const tvPanel = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.65, 0.05), glossyBlackMat);
    tvPanel.position.set(0.14, 1.04, -0.18);
    const tvScreen = new THREE.Mesh(
      new THREE.BoxGeometry(1.08, 0.58, 0.055),
      new THREE.MeshStandardMaterial({ color: 0x16a34a, emissive: 0x15803d, emissiveIntensity: 0.42 })
    );
    tvScreen.position.set(0.14, 1.04, -0.175);
    g.add(stand, standTop, psBase, psCore, plateL, plateR, discDrive, stripL, stripR, addDualSense(0.08, 0.14, 0.2), addDualSense(0.36, 0.12, -0.25), tvPanel, tvScreen);
    return finalize();
  }

  if (fid === 'liv_gaming_pc') {
    const desk = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.07, 0.78), glossyBlackMat);
    desk.position.y = 0.75;
    const legL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.75, 0.72), darkMat);
    legL.position.set(-0.76, 0.375, 0);
    const legR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.75, 0.72), darkMat);
    legR.position.set(0.76, 0.375, 0);
    const monitor = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.44, 0.05), darkMat);
    monitor.position.set(-0.18, 1.12, -0.16);
    const rgbMat = new THREE.MeshStandardMaterial({ color: 0xa855f7, emissive: 0x9333ea, emissiveIntensity: 0.9 });
    const screen = new THREE.Mesh(new THREE.BoxGeometry(0.89, 0.38, 0.056), new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.55 }));
    screen.position.set(-0.18, 1.12, -0.155);
    const tower = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.52, 0.48), glossyBlackMat);
    tower.position.set(0.55, 1.05, -0.05);
    const towerGlass = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.44, 0.4), glassMat);
    towerGlass.position.set(0.41, 1.05, -0.05);
    const rgbStrip = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.42, 0.05), rgbMat);
    rgbStrip.position.set(0.42, 1.05, 0.12);
    const kb = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.025, 0.16), rgbMat);
    kb.position.set(-0.2, 0.8, 0.14);
    g.add(desk, legL, legR, monitor, screen, tower, towerGlass, rgbStrip, kb);
    return finalize();
  }

  if (fid === 'liv_oled_tv') {
    const consoleBase = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.44, 0.48), darkWoodMat);
    consoleBase.position.y = 0.22;
    const panel = new THREE.Mesh(new THREE.BoxGeometry(2.05, 1.16, 0.05), glossyBlackMat);
    panel.position.set(0, 1.24, -0.08);
    const oled = new THREE.Mesh(
      new THREE.BoxGeometry(1.98, 1.09, 0.056),
      new THREE.MeshStandardMaterial({ color: 0x0ea5e9, emissive: 0x0369a1, emissiveIntensity: 0.5 })
    );
    oled.position.set(0, 1.24, -0.075);
    const neck = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.3, 0.08), chromeMat);
    neck.position.set(0, 0.58, -0.08);
    g.add(consoleBase, neck, panel, oled);
    return finalize();
  }

  if (fid === 'liv_leather_sofa') {
    const leatherMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.38, metalness: 0.08 });
    const mainSeat = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.42, 0.98), leatherMat);
    mainSeat.position.set(0, 0.24, -0.12);
    const chaise = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.42, 0.72), leatherMat);
    chaise.position.set(0.75, 0.24, 0.68);
    const back = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.78, 0.24), leatherMat);
    back.position.set(0, 0.56, -0.5);
    const armL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.58, 0.98), leatherMat);
    armL.position.set(-1.12, 0.44, -0.12);
    const coffeeTbl = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.06, 0.55), glassMat);
    coffeeTbl.position.set(-0.35, 0.36, 0.65);
    g.add(mainSeat, chaise, back, armL, coffeeTbl);
    return finalize();
  }

  if (fid === 'liv_soundbar') {
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.36, 0.42), darkWoodMat);
    shelf.position.y = 0.18;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.1, 0.14), glossyBlackMat);
    bar.position.set(0, 0.42, 0.05);
    const sub = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.44, 0.36), glossyBlackMat);
    sub.position.set(-0.98, 0.22, 0);
    const woofer = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.03, 18), chromeMat);
    woofer.rotation.x = Math.PI / 2;
    woofer.position.set(-0.98, 0.22, 0.18);
    g.add(shelf, bar, sub, woofer);
    return finalize();
  }

  if (fid === 'liv_chandelier') {
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.9, 10), goldMat);
    rod.position.y = 2.75;
    const ringOuter = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.035, 10, 28), goldMat);
    ringOuter.rotation.x = Math.PI / 2;
    ringOuter.position.y = 2.28;
    const ringInner = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.03, 10, 24), goldMat);
    ringInner.rotation.x = Math.PI / 2;
    ringInner.position.y = 2.08;
    const crystalMat = new THREE.MeshStandardMaterial({ color: 0xfef9c3, emissive: 0xfef08a, emissiveIntensity: 0.95, roughness: 0.1 });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const drop = new THREE.Mesh(new THREE.OctahedronGeometry(0.075), crystalMat);
      drop.position.set(Math.cos(a) * 0.55, 2.16, Math.sin(a) * 0.55);
      g.add(drop);
    }
    g.add(rod, ringOuter, ringInner);
    return finalize();
  }

  if (fid === 'kit_fridge_double') {
    const steelMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.25, metalness: 0.72 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.06, 2.05, 0.84), steelMat);
    body.position.y = 1.03;
    const seamV = new THREE.Mesh(new THREE.BoxGeometry(0.03, 1.38, 0.86), darkMat);
    seamV.position.set(0, 1.36, 0);
    const seamH = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.03, 0.86), darkMat);
    seamH.position.set(0, 0.66, 0);
    const handleL = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.72, 10), chromeMat);
    handleL.position.set(-0.08, 1.35, 0.45);
    const handleR = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.72, 10), chromeMat);
    handleR.position.set(0.08, 1.35, 0.45);
    const dispenser = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.34, 0.04), glossyBlackMat);
    dispenser.position.set(-0.28, 1.36, 0.42);
    g.add(body, seamV, seamH, handleL, handleR, dispenser);
    return finalize();
  }

  if (fid === 'kit_smart_cooker') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.9, 0.8), chromeMat);
    body.position.y = 0.45;
    const cooktop = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.06, 0.82), glossyBlackMat);
    cooktop.position.y = 0.93;
    const ovenGlass = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.44, 0.04), new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 0.35 }));
    ovenGlass.position.set(0, 0.44, 0.4);
    for (const bx of [-0.36, 0.36]) {
      for (const bz of [-0.2, 0.2]) {
        const burner = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.14, 0.04, 14), darkMat);
        burner.position.set(bx, 0.98, bz);
        g.add(burner);
      }
    }
    g.add(body, cooktop, ovenGlass);
    return finalize();
  }

  if (fid === 'kit_yam_pounder') {
    const counter = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.76, 0.65), woodMat);
    counter.position.y = 0.38;
    const motorBase = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.21, 0.22, 18), chromeMat);
    motorBase.position.y = 0.87;
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.17, 0.28, 18), brightMat);
    bowl.position.y = 1.12;
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, 0.06, 18), glassMat);
    lid.position.y = 1.29;
    g.add(counter, motorBase, bowl, lid);
    return finalize();
  }

  if (fid === 'kit_microwave') {
    const stand = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.78, 0.62), darkWoodMat);
    stand.position.y = 0.39;
    const shell = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.38, 0.44), glossyBlackMat);
    shell.position.y = 0.97;
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.3, 0.03), glassMat);
    door.position.set(-0.08, 0.97, 0.22);
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.05, 0.02), new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x10b981, emissiveIntensity: 0.9 }));
    led.position.set(0.24, 1.07, 0.22);
    g.add(stand, shell, door, led);
    return finalize();
  }

  if (fid === 'kit_marble_island') {
    const marbleMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.18, metalness: 0.06 });
    const island = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.92, 1.05), marbleMat);
    island.position.y = 0.46;
    const top = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.08, 1.18), brightMat);
    top.position.y = 0.95;
    for (const sx of [-0.65, 0.65]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.18, 0.62, 12), chromeMat);
      pole.position.set(sx, 0.31, 0.72);
      const cushion = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.08, 16), darkMat);
      cushion.position.set(sx, 0.65, 0.72);
      g.add(pole, cushion);
    }
    g.add(island, top);
    return finalize();
  }

  if (fid === 'bath_jacuzzi') {
    const deck = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.56, 1.45), woodMat);
    deck.position.y = 0.28;
    const rim = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.08, 1.28), brightMat);
    rim.position.y = 0.59;
    const water = new THREE.Mesh(
      new THREE.BoxGeometry(1.62, 0.06, 1.02),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.4, transparent: true, opacity: 0.85 })
    );
    water.position.y = 0.61;
    const faucet = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.3, 12), chromeMat);
    faucet.position.set(0, 0.72, -0.58);
    g.add(deck, rim, water, faucet);
    return finalize();
  }

  if (fid === 'bath_rain_shower') {
    const tray = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.14, 1.36), brightMat);
    tray.position.y = 0.07;
    const glassA = new THREE.Mesh(new THREE.BoxGeometry(1.36, 2.15, 0.05), glassMat);
    glassA.position.set(0, 1.14, 0.65);
    const glassB = new THREE.Mesh(new THREE.BoxGeometry(0.05, 2.15, 1.36), glassMat);
    glassB.position.set(-0.65, 1.14, 0);
    const rainHead = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.05, 0.45), chromeMat);
    rainHead.position.set(0, 2.18, -0.15);
    g.add(tray, glassA, glassB, rainHead);
    return finalize();
  }

  if (fid === 'bath_smart_toilet') {
    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 0.42, 18), brightMat);
    pedestal.position.y = 0.21;
    const bowl = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.16, 0.56), brightMat);
    bowl.position.set(0, 0.44, 0.06);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.05, 0.52), glossyBlackMat);
    lid.position.set(0, 0.54, 0.05);
    const tank = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.42, 0.2), brightMat);
    tank.position.set(0, 0.65, -0.22);
    g.add(pedestal, bowl, lid, tank);
    return finalize();
  }

  if (fid === 'bath_egyptian_towels') {
    const bathMat = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.04, 0.62), new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.9 }));
    bathMat.position.y = 0.02;
    const barL = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.95, 10), chromeMat);
    barL.position.set(-0.35, 0.48, -0.2);
    const barR = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.95, 10), chromeMat);
    barR.position.set(0.35, 0.48, -0.2);
    const towel = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.45, 0.09), new THREE.MeshStandardMaterial({ color: 0x059669, roughness: 0.85 }));
    towel.position.set(0, 0.72, -0.2);
    g.add(bathMat, barL, barR, towel);
    return finalize();
  }

  if (fid === 'room_king_bed') {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.36, 2.15), darkWoodMat);
    frame.position.y = 0.2;
    const mattress = new THREE.Mesh(new THREE.BoxGeometry(2.28, 0.3, 1.98), brightMat);
    mattress.position.y = 0.5;
    const duvet = new THREE.Mesh(new THREE.BoxGeometry(2.32, 0.32, 1.32), new THREE.MeshStandardMaterial({ color: 0x065f46, roughness: 0.65 }));
    duvet.position.set(0, 0.52, 0.34);
    const headboard = new THREE.Mesh(new THREE.BoxGeometry(2.48, 1.32, 0.2), goldMat);
    headboard.position.set(0, 0.68, -1.0);
    const pillowL = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.14, 0.42), brightMat);
    pillowL.position.set(-0.55, 0.72, -0.68);
    const pillowR = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.14, 0.42), brightMat);
    pillowR.position.set(0.55, 0.72, -0.68);
    g.add(frame, mattress, duvet, headboard, pillowL, pillowR);
    return finalize();
  }

  if (fid === 'room_inverter_ac') {
    const casing = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.36, 0.28), brightMat);
    casing.position.y = 2.18;
    const louver = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.06, 0.12), darkMat);
    louver.position.set(0, 2.02, 0.12);
    const display = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.02), new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 1.0 }));
    display.position.set(0.42, 2.18, 0.15);
    g.add(casing, louver, display);
    return finalize();
  }

  if (fid === 'room_wardrobe') {
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.96, 2.2, 0.8), darkWoodMat);
    box.position.y = 1.1;
    const mirrorL = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.0, 0.04), glassMat);
    mirrorL.position.set(-0.47, 1.1, 0.41);
    const mirrorR = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.0, 0.04), glassMat);
    mirrorR.position.set(0.47, 1.1, 0.41);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(0.05, 2.04, 0.05), chromeMat);
    trim.position.set(0, 1.1, 0.41);
    g.add(box, mirrorL, mirrorR, trim);
    return finalize();
  }

  if (fid === 'room_persian_rug') {
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.03, 1.75), new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.92 }));
    base.position.y = 0.016;
    const border = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.034, 1.28), new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.88 }));
    border.position.y = 0.018;
    const medallion = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.038, 0.62), new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.88 }));
    medallion.position.y = 0.02;
    g.add(base, border, medallion);
    return finalize();
  }

  if (fid === 'comf_pure_inverter') {
    const rack = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.82, 0.52), darkMat);
    rack.position.y = 0.41;
    const inverter = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.72, 0.26), new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.3, metalness: 0.4 }));
    inverter.position.set(0, 1.38, -0.05);
    const lcd = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.03), new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 0.9 }));
    lcd.position.set(0, 1.46, 0.09);
    g.add(rack, inverter, lcd);
    return finalize();
  }

  if (fid === 'comf_solar_array') {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.62, 0.65), chromeMat);
    frame.position.y = 0.31;
    const panel = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.06, 1.05), new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.2, metalness: 0.6 }));
    panel.position.y = 0.78;
    panel.rotation.x = 0.36;
    g.add(frame, panel);
    return finalize();
  }

  if (fid === 'comf_generator_mikano') {
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.95, 1.18, 1.02), new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.35, metalness: 0.35 }));
    canopy.position.y = 0.65;
    const skid = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.14, 1.08), darkMat);
    skid.position.y = 0.07;
    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.48, 12), chromeMat);
    exhaust.position.set(0.65, 1.44, 0);
    const grille = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.65, 1.05), darkMat);
    grille.position.set(-0.35, 0.68, 0);
    g.add(canopy, skid, exhaust, grille);
    return finalize();
  }

  if (fid === 'comf_massage_chair') {
    const shell = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.78, 1.25), new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.35 }));
    shell.position.y = 0.42;
    const backrest = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.92, 0.35), glossyBlackMat);
    backrest.position.set(0, 0.88, -0.45);
    backrest.rotation.x = -0.35;
    const footrest = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.32, 0.44), glossyBlackMat);
    footrest.position.set(0, 0.3, 0.66);
    g.add(shell, backrest, footrest);
    return finalize();
  }

  if (fid === 'comf_treadmill_gym') {
    const deck = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.2, 1.96), glossyBlackMat);
    deck.position.y = 0.12;
    const belt = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.21, 1.65), darkMat);
    belt.position.set(0, 0.13, 0.1);
    const postL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.18, 0.1), chromeMat);
    postL.position.set(-0.44, 0.68, -0.82);
    const postR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.18, 0.1), chromeMat);
    postR.position.set(0.44, 0.68, -0.82);
    const consoleHead = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.26, 0.32), new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.35 }));
    consoleHead.position.set(0, 1.28, -0.78);
    g.add(deck, belt, postL, postR, consoleHead);
    return finalize();
  }

  if (fid === 'comf_herman_miller') {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.42, 0.1, 16), chromeMat);
    base.position.y = 0.05;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.42, 10), chromeMat);
    stem.position.y = 0.28;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.08, 0.58), glossyBlackMat);
    seat.position.y = 0.52;
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.72, 0.07), darkMat);
    back.position.set(0, 0.9, -0.26);
    g.add(base, stem, seat, back);
    return finalize();
  }

  if (fid === 'lux_steinway_piano') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.28, 1.55), glossyBlackMat);
    body.position.set(0, 0.78, -0.1);
    const goldTrim = new THREE.Mesh(new THREE.BoxGeometry(1.79, 0.05, 1.59), goldMat);
    goldTrim.position.set(0, 0.93, -0.1);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.05, 1.35), glossyBlackMat);
    lid.position.set(0, 1.18, -0.15);
    lid.rotation.z = 0.32;
    const keys = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.06, 0.32), brightMat);
    keys.position.set(0, 0.78, 0.74);
    for (const [lx, lz] of [[-0.75, -0.7], [0.75, -0.7], [-0.75, 0.65], [0.75, 0.65]]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.04, 0.75, 10), goldMat);
      leg.position.set(lx, 0.38, lz);
      g.add(leg);
    }
    const bench = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.46, 0.38), glossyBlackMat);
    bench.position.set(0, 0.23, 1.25);
    g.add(body, goldTrim, lid, keys, bench);
    return finalize();
  }

  const t = spec.propMeshType;
  if (t === 'door') {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.75, 2.55, 0.25), darkMat);
    frame.position.y = 1.28;
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(1.45, 2.4, 0.16), baseMat);
    leaf.position.y = 1.22;
    const handle = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 10), goldMat);
    handle.position.set(0.5, 1.1, -0.1);
    g.add(frame, leaf, handle);
  } else if (t === 'bed') {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.38, 2.0), woodMat);
    frame.position.y = 0.22;
    const mattress = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.28, 1.85), brightMat);
    mattress.position.y = 0.5;
    const duvet = new THREE.Mesh(new THREE.BoxGeometry(2.18, 0.3, 1.2), baseMat);
    duvet.position.set(0, 0.52, 0.32);
    const headboard = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.15, 0.18), woodMat);
    headboard.position.set(0, 0.6, -0.92);
    g.add(frame, mattress, duvet, headboard);
  } else if (t === 'sofa') {
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.42, 1.05), baseMat);
    base.position.y = 0.24;
    const back = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.8, 0.24), baseMat);
    back.position.set(0, 0.58, -0.4);
    const armL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.62, 1.05), baseMat);
    armL.position.set(-1.14, 0.45, 0);
    const armR = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.62, 1.05), baseMat);
    armR.position.set(1.14, 0.45, 0);
    g.add(base, back, armL, armR);
  } else if (t === 'tv') {
    const stand = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.52, 0.45), woodMat);
    stand.position.y = 0.26;
    const screen = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.05, 0.08), darkMat);
    screen.position.y = 1.2;
    const glow = new THREE.Mesh(
      new THREE.BoxGeometry(1.78, 0.92, 0.09),
      new THREE.MeshStandardMaterial({ color: 0x0ea5e9, emissive: 0x0284c7, emissiveIntensity: 0.45 })
    );
    glow.position.y = 1.2;
    g.add(stand, screen, glow);
  } else if (t === 'fridge') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.0, 2.1, 0.85), brightMat);
    body.position.y = 1.05;
    const split = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.04, 0.87), darkMat);
    split.position.y = 1.25;
    g.add(body, split);
  } else if (t === 'stove') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.9, 0.82), brightMat);
    body.position.y = 0.45;
    const top = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.08, 0.85), darkMat);
    top.position.y = 0.92;
    g.add(body, top);
  } else if (t === 'shower') {
    const tray = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.16, 1.4), brightMat);
    tray.position.y = 0.08;
    const wallA = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.2, 0.08), glassMat);
    wallA.position.set(0, 1.15, 0.66);
    const wallB = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.2, 1.4), glassMat);
    wallB.position.set(-0.66, 1.15, 0);
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.08, 14), darkMat);
    head.position.set(0, 2.15, -0.35);
    g.add(tray, wallA, wallB, head);
  } else if (t === 'wardrobe' || t === 'shelf_rack') {
    const box = new THREE.Mesh(new THREE.BoxGeometry(spec.w, 2.1, spec.d), woodMat);
    box.position.y = 1.05;
    const trim = new THREE.Mesh(new THREE.BoxGeometry(spec.w * 0.94, 1.9, 0.05), baseMat);
    trim.position.set(0, 1.05, spec.d / 2 + 0.01);
    g.add(box, trim);
  } else if (t === 'storage_crate' || t === 'pallet_stack') {
    const crate = new THREE.Mesh(new THREE.BoxGeometry(spec.w, 0.9, spec.d), baseMat);
    crate.position.y = 0.45;
    const lid = new THREE.Mesh(new THREE.BoxGeometry(spec.w * 1.04, 0.14, spec.d * 1.04), woodMat);
    lid.position.y = 0.92;
    g.add(crate, lid);
  } else if (t === 'lamp') {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.14, 1.65, 12), darkMat);
    pole.position.y = 0.82;
    const shade = new THREE.Mesh(
      new THREE.ConeGeometry(0.32, 0.42, 14),
      new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 0.65 })
    );
    shade.position.y = 1.72;
    g.add(pole, shade);
  } else if (t === 'atm') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.85, 0.75), darkMat);
    body.position.y = 0.92;
    const screen = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.48, 0.06),
      new THREE.MeshStandardMaterial({ color: accentHex, emissive: accentHex, emissiveIntensity: 0.55 })
    );
    screen.position.set(0, 1.28, 0.38);
    g.add(body, screen);
  } else if (t === 'counter_desk' || t === 'office_desk' || t === 'pulpit' || t === 'dj_booth') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(spec.w, 1.02, spec.d), woodMat);
    body.position.y = 0.51;
    const top = new THREE.Mesh(new THREE.BoxGeometry(spec.w + 0.12, 0.1, spec.d + 0.12), baseMat);
    top.position.y = 1.06;
    g.add(body, top);
    const monitor = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.45, 0.06), darkMat);
    monitor.position.set(0, 1.38, -0.1);
    g.add(monitor);
  } else if (t === 'dining_table') {
    const top = new THREE.Mesh(new THREE.BoxGeometry(spec.w, 0.12, spec.d), woodMat);
    top.position.y = 0.78;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.35, 0.76, 12), darkMat);
    leg.position.y = 0.38;
    g.add(top, leg);
  } else if (t === 'clothing_rack') {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(spec.w, 0.08, 0.1), darkMat);
    bar.position.y = 1.55;
    const legL = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.55, 8), darkMat);
    legL.position.set(-spec.w / 2 + 0.15, 0.77, 0);
    const legR = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.55, 8), darkMat);
    legR.position.set(spec.w / 2 - 0.15, 0.77, 0);
    const clothes = new THREE.Mesh(new THREE.BoxGeometry(spec.w - 0.5, 0.85, 0.55), baseMat);
    clothes.position.y = 1.1;
    g.add(bar, legL, legR, clothes);
  } else if (t === 'salon_chair') {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.5, 0.25, 16), darkMat);
    base.position.y = 0.12;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.22, 0.75), baseMat);
    seat.position.y = 0.55;
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.85, 0.18), baseMat);
    back.position.set(0, 0.95, -0.3);
    g.add(base, seat, back);
  } else if (t === 'medical_bed') {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.35, 1.25), brightMat);
    frame.position.y = 0.42;
    const sheet = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.2, 1.15), baseMat);
    sheet.position.y = 0.62;
    g.add(frame, sheet);
  } else if (t === 'treadmill') {
    const deck = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.22, 1.95), darkMat);
    deck.position.y = 0.14;
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.15, 0.2), baseMat);
    rail.position.set(0, 0.72, -0.82);
    g.add(deck, rail);
  } else if (t === 'car_plinth') {
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.35, 0.2, 28), darkMat);
    plinth.position.y = 0.1;
    const body = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.75, 1.65), baseMat);
    body.position.y = 0.65;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.58, 1.4), glassMat);
    cabin.position.set(-0.15, 1.25, 0);
    g.add(plinth, body, cabin);
  } else if (t === 'laptop_desk') {
    const legGeo = new THREE.CylinderGeometry(0.04, 0.04, 0.76, 8);
    for (const [lx, lz] of [
      [-spec.w / 2 + 0.1, -spec.d / 2 + 0.1],
      [spec.w / 2 - 0.1, -spec.d / 2 + 0.1],
      [-spec.w / 2 + 0.1, spec.d / 2 - 0.1],
      [spec.w / 2 - 0.1, spec.d / 2 - 0.1],
    ]) {
      const leg = new THREE.Mesh(legGeo, darkMat);
      leg.position.set(lx, 0.38, lz);
      g.add(leg);
    }
    const tabletop = new THREE.Mesh(new THREE.BoxGeometry(spec.w, 0.07, spec.d), woodMat);
    tabletop.position.y = 0.78;
    const laptopChassisMat = new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.28, metalness: 0.72 });
    const baseDeck = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.028, 0.38), laptopChassisMat);
    baseDeck.position.set(0, 0.83, 0.04);
    const keyboard = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.008, 0.2), darkMat);
    keyboard.position.set(0, 0.846, 0.0);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.36, 0.022), laptopChassisMat);
    lid.position.set(0, 1.0, -0.16);
    lid.rotation.x = -0.22;
    const display = new THREE.Mesh(
      new THREE.BoxGeometry(0.51, 0.31, 0.008),
      new THREE.MeshStandardMaterial({ color: 0x052e16, emissive: 0x10b981, emissiveIntensity: 0.75 })
    );
    display.position.set(0, 1.0, -0.145);
    display.rotation.x = -0.22;
    g.add(tabletop, baseDeck, keyboard, lid, display);
  } else if (t === 'pool_deck') {
    const coping = new THREE.Mesh(new THREE.BoxGeometry(spec.w, 0.24, spec.d), brightMat);
    coping.position.y = 0.12;
    const water = new THREE.Mesh(
      new THREE.BoxGeometry(spec.w - 0.55, 0.18, spec.d - 0.55),
      new THREE.MeshStandardMaterial({
        color: 0x0ea5e9,
        emissive: 0x0369a1,
        emissiveIntensity: 0.45,
        roughness: 0.12,
        transparent: true,
        opacity: 0.86,
      })
    );
    water.position.y = 0.17;
    const railL = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.65, 10), chromeMat);
    railL.position.set(-spec.w / 2 + 0.45, 0.45, spec.d / 2 - 0.3);
    const railR = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.65, 10), chromeMat);
    railR.position.set(-spec.w / 2 + 0.8, 0.45, spec.d / 2 - 0.3);
    const lounger = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.22, 1.55), woodMat);
    lounger.position.set(spec.w / 2 + 0.65, 0.14, 0);
    g.add(coping, water, railL, railR, lounger);
  } else if (t === 'spa_bed') {
    const base = new THREE.Mesh(new THREE.BoxGeometry(spec.w, 0.42, spec.d), woodMat);
    base.position.y = 0.21;
    const pad = new THREE.Mesh(new THREE.BoxGeometry(spec.w - 0.14, 0.16, spec.d - 0.14), brightMat);
    pad.position.y = 0.5;
    const bolster = new THREE.Mesh(
      new THREE.BoxGeometry(spec.w * 0.6, 0.12, 0.38),
      new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.7 })
    );
    bolster.position.set(0, 0.62, -spec.d / 2 + 0.34);
    const candle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.06, 0.18, 10),
      new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: 0.9 })
    );
    candle.position.set(spec.w / 2 - 0.25, 0.66, spec.d / 2 - 0.25);
    g.add(base, pad, bolster, candle);
  } else if (t === 'elevator_door') {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(spec.w, 2.55, 0.32), goldMat);
    frame.position.y = 1.275;
    const doorL = new THREE.Mesh(new THREE.BoxGeometry(spec.w * 0.43, 2.28, 0.36), chromeMat);
    doorL.position.set(-spec.w * 0.225, 1.15, 0);
    const doorR = new THREE.Mesh(new THREE.BoxGeometry(spec.w * 0.43, 2.28, 0.36), chromeMat);
    doorR.position.set(spec.w * 0.225, 1.15, 0);
    const indicator = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.14, 0.08),
      new THREE.MeshStandardMaterial({ color: accentHex, emissive: accentHex, emissiveIntensity: 0.85 })
    );
    indicator.position.set(0, 2.4, 0.18);
    g.add(frame, doorL, doorR, indicator);
  } else if (t === 'xray_scanner') {
    // Walk-through security arch + luggage conveyor belt & X-ray tunnel
    const pillarL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.25, 0.52), chromeMat);
    pillarL.position.set(-0.85, 1.125, 0);
    const pillarR = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.25, 0.52), chromeMat);
    pillarR.position.set(0.85, 1.125, 0);
    const header = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.34, 0.56), baseMat);
    header.position.set(0, 2.2, 0);
    const ledStrip = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 0.1, 0.6),
      new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x10b981, emissiveIntensity: 0.9 })
    );
    ledStrip.position.set(0, 2.22, 0);
    const belt = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.65, 2.0), darkMat);
    belt.position.set(1.55, 0.325, 0);
    const tunnel = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.72, 0.95), chromeMat);
    tunnel.position.set(1.55, 0.98, 0);
    const bag = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.24, 0.54), goldMat);
    bag.position.set(1.55, 0.78, 0.62);
    g.add(pillarL, pillarR, header, ledStrip, belt, tunnel, bag);
  } else if (t === 'baggage_carousel') {
    const base = new THREE.Mesh(new THREE.BoxGeometry(spec.w, 0.45, spec.d), chromeMat);
    base.position.y = 0.225;
    const track = new THREE.Mesh(new THREE.BoxGeometry(spec.w - 0.3, 0.12, spec.d - 0.3), darkMat);
    track.position.y = 0.51;
    const suitColors = [0x0284c7, 0xdc2626, 0xf59e0b];
    for (let i = 0; i < 3; i++) {
      const suit = new THREE.Mesh(
        new THREE.BoxGeometry(0.58, 0.34, 0.42),
        new THREE.MeshStandardMaterial({ color: suitColors[i], roughness: 0.4 })
      );
      suit.position.set(-1.2 + i * 1.2, 0.74, (i % 2 === 0 ? 0.38 : -0.38));
      g.add(suit);
    }
    g.add(base, track);
  } else if (t === 'flight_board') {
    const postL = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 2.35, 10), chromeMat);
    postL.position.set(-spec.w / 2 + 0.3, 1.175, 0);
    const postR = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 2.35, 10), chromeMat);
    postR.position.set(spec.w / 2 - 0.3, 1.175, 0);
    const screenFrame = new THREE.Mesh(new THREE.BoxGeometry(spec.w, 1.45, 0.18), darkMat);
    screenFrame.position.set(0, 1.75, 0);
    const boardMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      emissive: 0x0284c7,
      emissiveIntensity: 0.45,
    });
    const screenFace = new THREE.Mesh(new THREE.BoxGeometry(spec.w - 0.24, 1.2, 0.04), boardMat);
    screenFace.position.set(0, 1.75, 0.09);
    const tickerMat = new THREE.MeshStandardMaterial({
      color: accentHex,
      emissive: accentHex,
      emissiveIntensity: 0.9,
    });
    for (let row = 0; row < 3; row++) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(spec.w - 0.6, 0.12, 0.05), tickerMat);
      bar.position.set(0, 2.05 - row * 0.32, 0.11);
      g.add(bar);
    }
    g.add(postL, postR, screenFrame, screenFace);
  } else if (t === 'parked_jet') {
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.28, metalness: 0.2 });
    const fuse = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 2.9, 14), whiteMat);
    fuse.rotation.x = Math.PI / 2;
    fuse.position.set(0, 0.88, 0);
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.72, 14), whiteMat);
    nose.rotation.x = Math.PI / 2;
    nose.position.set(0, 0.88, 1.8);
    const cockpit = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.2, 0.36), glassMat);
    cockpit.position.set(0, 1.08, 1.38);
    const wings = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.1, 0.72), baseMat);
    wings.position.set(0, 0.82, 0.05);
    const tailH = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.08, 0.42), baseMat);
    tailH.position.set(0, 0.95, -1.28);
    const tailV = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.92, 0.58), baseMat);
    tailV.position.set(0, 1.38, -1.22);
    g.add(fuse, nose, cockpit, wings, tailH, tailV);
  } else if (t === 'npc_attendant') {
    // Ground stand disk; actual rigged 3D NPC employee avatar is spawned in scene setup
    const matDisk = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.45, 0.04, 18), baseMat);
    matDisk.position.y = 0.02;
    g.add(matDisk);
  }

  return finalize();
}

export const Interior3DCanvas: React.FC<Interior3DCanvasProps> = ({
  blueprint,
  avatar,
  lightsOn,
  isDecorateMode = false,
  selectedCustomId = null,
  onSelectCustomProp,
  onTriggerInteraction,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [nearbyProp, setNearbyProp] = useState<InteractivePropSpec | null>(null);
  const keysPressedRef = useRef<Set<string>>(new Set());
  const dpadDirRef = useRef<{ x: number; z: number }>({ x: 0, z: 0 });
  const walkTargetRef = useRef<{ active: boolean; x: number; z: number }>({ active: false, x: 0, z: 0 });
  const playerPosRef = useRef<{ x: number; z: number; rotY: number }>({
    x: blueprint.spawnX,
    z: blueprint.spawnZ,
    rotY: Math.PI,
  });

  const lightsOnRef = useRef(lightsOn);
  lightsOnRef.current = lightsOn;
  const blueprintRef = useRef(blueprint);
  blueprintRef.current = blueprint;
  const onTriggerRef = useRef(onTriggerInteraction);
  onTriggerRef.current = onTriggerInteraction;
  const nearbyPropRef = useRef<InteractivePropSpec | null>(null);
  nearbyPropRef.current = nearbyProp;
  const isDecorateRef = useRef(isDecorateMode);
  isDecorateRef.current = isDecorateMode;
  const onSelectCustomRef = useRef(onSelectCustomProp);
  onSelectCustomRef.current = onSelectCustomProp;

  const bpKey = `${blueprint.title}_${blueprint.category}_${blueprint.zoneTag || ''}_${blueprint.wallColorHex}_${blueprint.floorColorHex}_${blueprint.props.length}_${selectedCustomId || ''}`;
  const avatarKey = JSON.stringify(avatar || {});

  useEffect(() => {
    // Reset player spawn when entering a different building or switching hotel wings/zones
    playerPosRef.current = { x: blueprint.spawnX, z: blueprint.spawnZ, rotY: Math.PI };
    walkTargetRef.current.active = false;
  }, [blueprint.title, blueprint.category, blueprint.zoneTag]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        keysPressedRef.current.add(k);
        walkTargetRef.current.active = false;
      } else if (k === 'e' || k === 'enter') {
        if (nearbyPropRef.current) {
          onTriggerRef.current(nearbyPropRef.current);
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysPressedRef.current.delete(e.key.toLowerCase());
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let disposed = false;
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    } catch {
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x090d0b);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.45;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(48, width / height, 0.2, 100);
    camera.position.set(playerPosRef.current.x, 7.2, playerPosRef.current.z + 7.4);

    // Interior Lighting
    const hemiLight = new THREE.HemisphereLight(0xfffbeb, 0x1e293b, 0.95);
    scene.add(hemiLight);
    const sunLight = new THREE.DirectionalLight(0xfff7ed, 1.35);
    sunLight.position.set(5, 11, 6);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(1024, 1024);
    sunLight.shadow.camera.left = -12;
    sunLight.shadow.camera.right = 12;
    sunLight.shadow.camera.top = 10;
    sunLight.shadow.camera.bottom = -10;
    scene.add(sunLight);

    const warmCeilingLight = new THREE.PointLight(0xfef08a, 1.4, 24);
    warmCeilingLight.position.set(0, 3.3, 0);
    scene.add(warmCeilingLight);

    const bp = blueprintRef.current;

    // Floor Slab
    const floorGeo = new THREE.BoxGeometry(bp.width, 0.24, bp.depth);
    const floorMat = new THREE.MeshStandardMaterial({
      color: bp.floorColorHex,
      roughness: bp.floorTileGrid ? 0.35 : 0.72,
      metalness: 0.06,
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.position.y = -0.12;
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);

    const gridHelper = new THREE.GridHelper(bp.width, 18, 0x000000, 0x000000);
    (gridHelper.material as THREE.Material).transparent = true;
    (gridHelper.material as THREE.Material).opacity = 0.09;
    gridHelper.position.y = 0.01;
    scene.add(gridHelper);

    // Perimeter Walls (Back, Left, Right; Front wall low cutaway so angled camera never clips!)
    const wallMat = new THREE.MeshStandardMaterial({ color: bp.wallColorHex, roughness: 0.75 });
    const wallMeshes: THREE.Mesh[] = [];
    const buildWallBox = (w: number, h: number, d: number, x: number, z: number, colorHex?: number) => {
      const mat = colorHex ? new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.75 }) : wallMat;
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, h / 2, z);
      m.castShadow = true;
      m.receiveShadow = true;
      scene.add(m);
      wallMeshes.push(m);
    };

    buildWallBox(bp.width + 0.4, 3.2, 0.3, 0, -bp.depth / 2 - 0.15); // Back
    buildWallBox(0.3, 3.2, bp.depth + 0.3, -bp.width / 2 - 0.15, 0); // Left
    buildWallBox(0.3, 3.2, bp.depth + 0.3, bp.width / 2 + 0.15, 0); // Right
    // Front cutaway walls flanking entrance door
    buildWallBox(bp.width / 2 - 1.2, 0.85, 0.28, -(bp.width / 4 + 0.6), bp.depth / 2 + 0.14);
    buildWallBox(bp.width / 2 - 1.2, 0.85, 0.28, bp.width / 4 + 0.6, bp.depth / 2 + 0.14);

    // Interior partition walls
    for (const pw of bp.walls) {
      buildWallBox(pw.w, pw.h || 3.0, pw.d, pw.x, pw.z, pw.color);
    }

    // Build Interactive 3D Props, NPC Staff & Selection Ring
    const propHitMeshes: THREE.Object3D[] = [];
    const npcAvatars: Array<ReturnType<typeof createRiggedAvatar3D>> = [];
    const skinTones = ['#8d5524', '#6f4222', '#c68642', '#e0ac69', '#523018'];
    for (let idx = 0; idx < bp.props.length; idx++) {
      const prop = bp.props[idx];
      const propGroup = createPropMesh(prop, prop.accentHex || 0x10b981);
      propGroup.position.set(prop.x, 0, prop.z);
      if (prop.rotationY) propGroup.rotation.y = prop.rotationY;
      propGroup.userData = { prop };
      scene.add(propGroup);

      if (prop.propMeshType === 'npc_attendant') {
        const isFemale =
          prop.id.includes('receptionist') ||
          prop.id.includes('spa') ||
          prop.id.includes('agent_checkin') ||
          prop.id.includes('agent_gate');
        const npcAvatar = createRiggedAvatar3D({
          gender: isFemale ? 'female' : 'male',
          skinTone: skinTones[idx % skinTones.length],
          bodyBuild: 'average',
          faceShape: 'oval',
          eyeStyle: 'classic',
          eyebrowStyle: 'natural',
          noseStyle: 'balanced',
          mouthStyle: 'smile',
          hairstyle: isFemale ? 'ponytail' : 'fade',
          hairColor: '#18181b',
          outfit: isFemale ? 'female_corporate' : 'corporate',
          height: 'average',
          accessory: prop.id.includes('concierge') ? 'designer_shades' : 'none',
        });
        npcAvatar.group.position.set(prop.x, 0.03, prop.z);
        npcAvatar.group.rotation.y = prop.rotationY || 0;
        scene.add(npcAvatar.group);
        npcAvatars.push(npcAvatar);
      }

      // Subtle emerald interactive floor ring around prop
      const isSelected = selectedCustomId && prop.id === `custom_${selectedCustomId}`;
      const ringGeo = new THREE.RingGeometry(Math.max(prop.w, prop.d) * 0.48, Math.max(prop.w, prop.d) * 0.56, 24);
      const ringMat = new THREE.MeshBasicMaterial({
        color: isSelected ? 0xfbbf24 : prop.actionType === 'exit_door' ? 0x34d399 : 0x38bdf8,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: isSelected ? 0.9 : 0.32,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(prop.x, 0.02, prop.z);
      scene.add(ring);

      const hit = new THREE.Mesh(
        new THREE.BoxGeometry(Math.max(1.2, prop.w), 2.2, Math.max(1.2, prop.d)),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hit.position.set(prop.x, 1.1, prop.z);
      hit.userData = { prop };
      scene.add(hit);
      propHitMeshes.push(hit);
    }

    // Spawn Player's Authoritative Customized 3D Avatar inside Entrance!
    const playerAvatar = createRiggedAvatar3D(avatar);
    playerAvatar.group.position.set(playerPosRef.current.x, 0, playerPosRef.current.z);
    playerAvatar.group.rotation.y = playerPosRef.current.rotY;
    scene.add(playerAvatar.group);

    // Click-on-floor or Click-on-prop raycaster
    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const handlePointerUp = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(ndc, camera);

      const propHits = raycaster.intersectObjects(propHitMeshes, false);
      if (propHits.length > 0) {
        const hitProp = propHits[0].object.userData?.prop as InteractivePropSpec | undefined;
        if (hitProp) {
          if (isDecorateRef.current && hitProp.id.startsWith('custom_')) {
            onSelectCustomRef.current?.(hitProp.id.replace('custom_', ''));
            return;
          }
          const dist = Math.hypot(hitProp.x - playerPosRef.current.x, hitProp.z - playerPosRef.current.z);
          if (dist <= 2.9) {
            onTriggerRef.current(hitProp);
          } else {
            // Walk close to clicked prop
            walkTargetRef.current = { active: true, x: hitProp.x, z: hitProp.z + (hitProp.z < 0 ? 1.4 : -1.4) };
          }
          return;
        }
      }

      const floorHits = raycaster.intersectObject(floorMesh, false);
      if (floorHits.length > 0) {
        const pt = floorHits[0].point;
        walkTargetRef.current = {
          active: true,
          x: THREE.MathUtils.clamp(pt.x, -bp.width / 2 + 0.8, bp.width / 2 - 0.8),
          z: THREE.MathUtils.clamp(pt.z, -bp.depth / 2 + 0.8, bp.depth / 2 - 0.8),
        };
      }
    };
    renderer.domElement.addEventListener('pointerup', handlePointerUp);

    const resizeObs = new ResizeObserver((entries) => {
      if (disposed) return;
      for (const entry of entries) {
        const w = Math.max(1, entry.contentRect.width);
        const h = Math.max(1, entry.contentRect.height);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    });
    resizeObs.observe(container);

    // Collision Check (Walls & Colliding Furniture AABBs)
    const isBlocked = (nx: number, nz: number): boolean => {
      const margin = 0.45;
      if (nx < -bp.width / 2 + margin || nx > bp.width / 2 - margin) return true;
      if (nz < -bp.depth / 2 + margin || nz > bp.depth / 2 - margin) return true;
      for (const w of bp.walls) {
        if (Math.abs(nx - w.x) < w.w / 2 + 0.35 && Math.abs(nz - w.z) < w.d / 2 + 0.35) {
          return true;
        }
      }
      for (const p of bp.props) {
        if (!p.collides) continue;
        if (Math.abs(nx - p.x) < p.w / 2 + 0.3 && Math.abs(nz - p.z) < p.d / 2 + 0.3) {
          return true;
        }
      }
      return false;
    };

    let rafId = 0;
    let prev = performance.now();
    const start = prev;
    let lastNearbyId: string | null = null;

    const animate = (now: number) => {
      if (disposed) return;
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(0.05, Math.max(0.001, (now - prev) / 1000));
      const elapsed = (now - start) / 1000;
      prev = now;

      // Update lighting state
      const lOn = lightsOnRef.current;
      hemiLight.intensity = lOn ? 1.0 : 0.32;
      sunLight.intensity = lOn ? 1.35 : 0.35;
      warmCeilingLight.intensity = lOn ? 1.4 : 0.12;

      // Movement vector from keyboard + mobile D-pad + click-to-walk
      let vx = dpadDirRef.current.x;
      let vz = dpadDirRef.current.z;
      const ks = keysPressedRef.current;
      if (ks.has('w') || ks.has('arrowup')) vz -= 1;
      if (ks.has('s') || ks.has('arrowdown')) vz += 1;
      if (ks.has('a') || ks.has('arrowleft')) vx -= 1;
      if (ks.has('d') || ks.has('arrowright')) vx += 1;

      if (vx === 0 && vz === 0 && walkTargetRef.current.active) {
        const dx = walkTargetRef.current.x - playerPosRef.current.x;
        const dz = walkTargetRef.current.z - playerPosRef.current.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.25) {
          walkTargetRef.current.active = false;
        } else {
          vx = dx / d;
          vz = dz / d;
        }
      }

      const len = Math.hypot(vx, vz);
      const isMoving = len > 0.05;
      if (isMoving) {
        const speed = 4.6;
        const nx = (vx / len) * speed * dt;
        const nz = (vz / len) * speed * dt;

        // Axis-separated sliding collision
        if (!isBlocked(playerPosRef.current.x + nx, playerPosRef.current.z)) {
          playerPosRef.current.x += nx;
        }
        if (!isBlocked(playerPosRef.current.x, playerPosRef.current.z + nz)) {
          playerPosRef.current.z += nz;
        }

        const targetAngle = Math.atan2(vx, vz);
        let diff = targetAngle - playerPosRef.current.rotY;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        playerPosRef.current.rotY += diff * Math.min(1, dt * 12);
      }

      playerAvatar.group.position.set(playerPosRef.current.x, 0, playerPosRef.current.z);
      playerAvatar.group.rotation.y = playerPosRef.current.rotY;
      playerAvatar.updateAnimation(elapsed, dt, isMoving ? 'walk' : 'idle');
      for (const npc of npcAvatars) {
        npc.updateAnimation(elapsed, dt, 'idle');
      }

      // Smooth angled third-person follow camera inside room
      const goalCamX = playerPosRef.current.x * 0.72;
      const goalCamZ = playerPosRef.current.z + 7.2;
      camera.position.x = THREE.MathUtils.damp(camera.position.x, goalCamX, 6.0, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, 7.1, 6.0, dt);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, goalCamZ, 6.0, dt);
      camera.lookAt(playerPosRef.current.x * 0.85, 0.9, playerPosRef.current.z - 0.6);

      // Find nearest interactive prop within proximity radius
      let closest: InteractivePropSpec | null = null;
      let bestDist = 2.6;
      for (const p of bp.props) {
        const d = Math.hypot(p.x - playerPosRef.current.x, p.z - playerPosRef.current.z);
        if (d < bestDist) {
          bestDist = d;
          closest = p;
        }
      }
      if ((closest?.id || null) !== lastNearbyId) {
        lastNearbyId = closest?.id || null;
        setNearbyProp(closest);
      }

      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      resizeObs.disconnect();
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      playerAvatar.dispose();
      for (const npc of npcAvatars) {
        npc.dispose();
      }
      floorGeo.dispose();
      floorMat.dispose();
      wallMat.dispose();
      envRT.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [bpKey, avatarKey]);

  const setPad = (dx: number, dz: number) => {
    dpadDirRef.current = { x: dx, z: dz };
    if (dx !== 0 || dz !== 0) walkTargetRef.current.active = false;
  };

  return (
    <div className="relative w-full h-full select-none overflow-hidden bg-zinc-950">
      <div ref={containerRef} className="w-full h-full cursor-pointer" />

      {/* Room Zones HUD Indicator */}
      <div className="absolute top-3 left-3 z-20 pointer-events-none hidden sm:flex flex-wrap gap-1.5 max-w-md">
        {blueprint.roomLabels.map((r) => (
          <span
            key={r.name}
            className="px-2.5 py-1 rounded-lg bg-zinc-950/75 border border-zinc-800/90 text-[10px] font-mono text-zinc-300"
          >
            {r.name}
          </span>
        ))}
      </div>

      {/* Controls Tip */}
      <div className="absolute top-3 right-3 z-20 pointer-events-none hidden sm:block px-3 py-1 rounded-lg bg-zinc-950/80 border border-zinc-800 text-[10px] font-mono text-zinc-400">
        WASD / Arrows or Tap Floor to Walk · [E] Interact
      </div>

      {/* Proximity Interact Prompt */}
      {nearbyProp && (
        <div className="absolute bottom-24 sm:bottom-8 left-1/2 -translate-x-1/2 z-30">
          <button
            type="button"
            onClick={() => onTriggerInteraction(nearbyProp)}
            className="px-5 py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-black font-black text-xs sm:text-sm shadow-2xl shadow-emerald-500/30 border-2 border-emerald-200 flex items-center gap-2 cursor-pointer transition-transform active:scale-95"
          >
            <span className="px-1.5 py-0.5 rounded bg-black text-emerald-300 font-mono text-[10px]">E</span>
            <span>{nearbyProp.label}</span>
          </button>
        </div>
      )}

      {/* Mobile / Touch On-Screen D-Pad */}
      <div className="absolute bottom-4 left-4 z-30 grid grid-cols-3 gap-1 w-28 h-28 bg-zinc-950/75 p-1.5 rounded-2xl border border-zinc-800 backdrop-blur-md">
        <div />
        <button
          type="button"
          onPointerDown={() => setPad(0, -1)}
          onPointerUp={() => setPad(0, 0)}
          onPointerLeave={() => setPad(0, 0)}
          className="rounded-lg bg-zinc-800 active:bg-emerald-500 active:text-black text-white font-black text-xs flex items-center justify-center"
        >
          ▲
        </button>
        <div />
        <button
          type="button"
          onPointerDown={() => setPad(-1, 0)}
          onPointerUp={() => setPad(0, 0)}
          onPointerLeave={() => setPad(0, 0)}
          className="rounded-lg bg-zinc-800 active:bg-emerald-500 active:text-black text-white font-black text-xs flex items-center justify-center"
        >
          ◀
        </button>
        <div className="rounded-lg bg-zinc-900 border border-zinc-800 flex items-center justify-center text-[9px] font-mono text-zinc-500">
          WALK
        </div>
        <button
          type="button"
          onPointerDown={() => setPad(1, 0)}
          onPointerUp={() => setPad(0, 0)}
          onPointerLeave={() => setPad(0, 0)}
          className="rounded-lg bg-zinc-800 active:bg-emerald-500 active:text-black text-white font-black text-xs flex items-center justify-center"
        >
          ▶
        </button>
        <div />
        <button
          type="button"
          onPointerDown={() => setPad(0, 1)}
          onPointerUp={() => setPad(0, 0)}
          onPointerLeave={() => setPad(0, 0)}
          className="rounded-lg bg-zinc-800 active:bg-emerald-500 active:text-black text-white font-black text-xs flex items-center justify-center"
        >
          ▼
        </button>
        <div />
      </div>
    </div>
  );
};
