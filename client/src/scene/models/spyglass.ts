import type * as THREE from 'three';
import { Parts, lathe } from './shape.ts';

const BRASS = 0xc9923a, LEATHER = 0x5a2a1a, DARK = 0x17130f, GLASS = 0x8fc4d8;

/** Brass spyglass, drawn out to 0.58 m, thin end to the eye. You look in at z = -0.2 and out at z = 0.38. */
export function spyglass(): THREE.BufferGeometry {
  const { metal, plain, build } = open();
  metal.color(BRASS);
  // The cup you put your eye to, then two draws, each a little wider than the last, with a rolled ring where they slide.
  lathe(metal, [0, 0, -0.2], [0, 0, 1], [[0.008, 0.009], [0, 0.017], [0.002, 0.024], [0.01, 0.025], [0.02, 0.019], [0.026, 0.0165], [0.118, 0.0165]], 14, [0.4, 0.8, 1.3, 1.1, 0.8, 1]);
  lathe(metal, [0, 0, -0.084], [0, 0, 1], [[0, 0.0165], [0, 0.0235], [0.004, 0.0255], [0.011, 0.0255], [0.015, 0.0225], [0.12, 0.0225]], 14, [0.7, 1.35, 1.2, 0.85, 1]);
  lathe(metal, [0, 0, 0.034], [0, 0, 1], [[0, 0.0225], [0, 0.031], [0.005, 0.0335], [0.014, 0.0335], [0.019, 0.03]], 14, [0.7, 1.35, 1.2, 0.85]);
  // The barrel is bound in leather, stitched along its edges.
  plain.color(LEATHER);
  lathe(plain, [0, 0, 0.053], [0, 0, 1], [[0, 0.0305], [0.004, 0.0325], [0.01, 0.031], [0.128, 0.034], [0.246, 0.037], [0.252, 0.0385], [0.256, 0.036]], 14, [1.4, 0.8, 1, 1.08, 1.4, 0.8]);
  // The big end flares, and turns in to a dark throat with the glass in it.
  metal.color(BRASS);
  lathe(metal, [0, 0, 0.306], [0, 0, 1], [[0, 0.036], [0.003, 0.0405], [0.012, 0.0405], [0.016, 0.038], [0.052, 0.039], [0.06, 0.0435], [0.072, 0.0435], [0.074, 0.038], [0.062, 0.036]], 16, [1.3, 1.1, 0.8, 1, 1.2, 1.4, 1.2, 0.45]);
  metal.color(DARK); metal.disc([0, 0, -0.1925], [0, 0, -1], 0, 0.0095, 12);
  metal.color(GLASS, 0.75); metal.disc([0, 0, 0.368], [0, 0, 1], 0, 0.0365, 14);
  return build();
}
function open() { const p = new Parts(); return { metal: p.metal, plain: p.plain, build: () => p.build() }; }
