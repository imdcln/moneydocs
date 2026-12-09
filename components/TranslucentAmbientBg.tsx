"use client";

import { useEffect, useState } from "react";

interface LightOrb {
  id: number;
  size: string;
  tint: string;
  tintOuter: string;
  duration: string;
  tx0: string;
  ty0: string;
  s0: number;
  tx1: string;
  ty1: string;
  s1: number;
  tx2: string;
  ty2: string;
  s2: number;
  tx3: string;
  ty3: string;
  s3: number;
}

const TINT_PAIRS: Array<[string, string]> = [
  ["var(--color-primary-light)", "var(--color-primary)"],
  ["var(--color-primary)", "var(--color-primary-dark)"],
  ["var(--color-primary-light)", "var(--color-primary-dark)"],
  ["var(--color-primary)", "var(--color-primary)"],
];

// Spread starting sectors across the viewport so lights never clump at the same origin
const START_SECTORS: Array<[number, number]> = [
  [-14, -12],
  [44, 48],
  [46, -10],
  [-12, 46],
];

const rand = (min: number, max: number) => min + Math.random() * (max - min);

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function createRandomLights(): LightOrb[] {
  const count = 3;
  const sectors = shuffle(START_SECTORS);
  const tints = shuffle(TINT_PAIRS);

  return Array.from({ length: count }, (_, i) => {
    const [baseX, baseY] = sectors[i % sectors.length];
    const [tint, tintOuter] = tints[i % tints.length];

    // Large square bounds so the radial-gradient is a true circle and spreads softly without a visible edge
    const sizeVw = rand(65, 92);

    const x0 = baseX + rand(-10, 10);
    const y0 = baseY + rand(-10, 10);

    return {
      id: i,
      size: `max(460px, ${sizeVw.toFixed(1)}vw)`,
      tint,
      tintOuter,
      // Distinct, very slow durations (56s - 94s) so each light moves at its own calm pace
      duration: `${(56 + i * 11 + rand(0, 14)).toFixed(1)}s`,
      tx0: `${x0.toFixed(1)}vw`,
      ty0: `${y0.toFixed(1)}vh`,
      s0: Number(rand(0.95, 1.08).toFixed(2)),
      tx1: `${rand(-22, 52).toFixed(1)}vw`,
      ty1: `${rand(-20, 52).toFixed(1)}vh`,
      s1: Number(rand(0.92, 1.15).toFixed(2)),
      tx2: `${rand(-22, 52).toFixed(1)}vw`,
      ty2: `${rand(-20, 52).toFixed(1)}vh`,
      s2: Number(rand(0.9, 1.14).toFixed(2)),
      tx3: `${rand(-22, 52).toFixed(1)}vw`,
      ty3: `${rand(-20, 52).toFixed(1)}vh`,
      s3: Number(rand(0.94, 1.12).toFixed(2)),
    };
  });
}

export function TranslucentAmbientBg() {
  const [lights, setLights] = useState<LightOrb[]>([]);

  useEffect(() => {
    setLights(createRandomLights());
  }, []);

  return (
    <div aria-hidden="true" className="translucent-ambient-bg">
      {lights.map((light) => (
        <span
          key={light.id}
          className="translucent-ambient-light"
          style={
            {
              width: light.size,
              height: light.size,
              "--ambient-tint": light.tint,
              "--ambient-tint-outer": light.tintOuter,
              "--ambient-duration": light.duration,
              "--tx-0": light.tx0,
              "--ty-0": light.ty0,
              "--s-0": light.s0,
              "--tx-1": light.tx1,
              "--ty-1": light.ty1,
              "--s-1": light.s1,
              "--tx-2": light.tx2,
              "--ty-2": light.ty2,
              "--s-2": light.s2,
              "--tx-3": light.tx3,
              "--ty-3": light.ty3,
              "--s-3": light.s3,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}
