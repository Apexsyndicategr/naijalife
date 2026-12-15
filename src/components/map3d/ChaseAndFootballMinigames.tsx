/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import { Footprints, Shield, Trophy, Zap } from 'lucide-react';

interface AgberoChaseMinigameProps {
  energy: number;
  health: number;
  difficulty: 1 | 2 | 3;
  npcName: string;
  isCanada: boolean;
  onComplete: (won: boolean) => void;
  onAbort: () => void;
}

interface Obstacle {
  lane: number; // 0, 1, 2
  y: number; // 0..100
  kind: 'cone' | 'puddle' | 'cart';
}

export const AgberoChaseMinigame: React.FC<AgberoChaseMinigameProps> = ({
  energy,
  health,
  difficulty,
  npcName,
  isCanada,
  onComplete,
  onAbort,
}) => {
  const maxStamina = Math.max(40, Math.min(100, Math.round(energy * 0.72 + health * 0.28)));
  const [stamina, setStamina] = useState(maxStamina);
  const [lane, setLane] = useState(1);
  const [progress, setProgress] = useState(18); // reach 100 to escape
  const [pursuerDist, setPursuerDist] = useState(18); // reaches >= progress => caught
  const [obstacles, setObstacles] = useState<Obstacle[]>([]);
  const [hitFlash, setHitFlash] = useState(false);

  const stateRef = useRef({
    stamina: maxStamina,
    lane: 1,
    progress: 18,
    pursuer: 0,
    obstacles: [] as Obstacle[],
    finished: false,
    sprintCooldown: 0,
  });

  const triggerSprint = () => {
    const s = stateRef.current;
    if (s.finished || s.stamina < 8 || s.sprintCooldown > 0) return;
    s.stamina = Math.max(0, s.stamina - 8);
    s.progress = Math.min(100, s.progress + 7.2);
    s.sprintCooldown = 0.28;
    setStamina(Math.round(s.stamina));
    setProgress(Math.round(s.progress));
  };

  const moveLane = (delta: number) => {
    const s = stateRef.current;
    if (s.finished) return;
    s.lane = Math.max(0, Math.min(2, s.lane + delta));
    setLane(s.lane);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        moveLane(-1);
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        moveLane(1);
      } else if (e.key === ' ' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        triggerSprint();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let spawnAcc = 0;
    const pursuerRate = difficulty === 3 ? 8.2 : difficulty === 2 ? 6.8 : 5.4;
    const baseRunRate = 5.4 + Math.max(0, (energy - 40) * 0.04);

    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const s = stateRef.current;
      if (s.finished) return;

      s.sprintCooldown = Math.max(0, s.sprintCooldown - dt);
      // Natural forward pace slows slightly if exhausted
      const fatigueMult = s.stamina > 15 ? 1 : 0.62;
      s.progress += baseRunRate * fatigueMult * dt;
      s.pursuer += pursuerRate * dt;
      s.stamina = Math.min(maxStamina, s.stamina + 3.6 * dt);

      spawnAcc += dt;
      if (spawnAcc > (difficulty === 3 ? 0.68 : 0.88)) {
        spawnAcc = 0;
        const kinds: Obstacle['kind'][] = ['cone', 'puddle', 'cart'];
        s.obstacles.push({
          lane: Math.floor(Math.random() * 3),
          y: -8,
          kind: kinds[Math.floor(Math.random() * kinds.length)],
        });
      }

      const nextObs: Obstacle[] = [];
      for (const ob of s.obstacles) {
        const ny = ob.y + (48 + difficulty * 9) * dt;
        if (ny >= 74 && ny <= 88 && ob.lane === s.lane) {
          // Hit obstacle
          s.stamina = Math.max(0, s.stamina - 13);
          s.progress = Math.max(s.pursuer + 2, s.progress - 5.5);
          setHitFlash(true);
          setTimeout(() => setHitFlash(false), 180);
          continue;
        }
        if (ny < 105) {
          nextObs.push({ ...ob, y: ny });
        }
      }
      s.obstacles = nextObs;

      setStamina(Math.round(s.stamina));
      setProgress(Math.min(100, Math.round(s.progress)));
      setPursuerDist(Math.max(0, Math.round(s.progress - s.pursuer)));
      setObstacles([...s.obstacles]);

      if (s.progress >= 100) {
        s.finished = true;
        onComplete(true);
        return;
      }
      if (s.pursuer >= s.progress) {
        s.finished = true;
        onComplete(false);
        return;
      }
      raf = requestAnimationFrame(step);
    };

    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [difficulty, energy, maxStamina, onComplete]);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2 text-xs font-bold">
        <span className="text-amber-300 flex items-center gap-1.5">
          <Footprints className="w-4 h-4" />
          Outrun {npcName}! ({pursuerDist}m lead)
        </span>
        <span className="text-emerald-300">{progress}% to Main Road</span>
      </div>

      {/* Progress & Stamina */}
      <div className="grid grid-cols-2 gap-2 text-[11px]">
        <div className="bg-zinc-900/90 border border-zinc-800 rounded-lg p-2">
          <div className="flex justify-between text-zinc-300 mb-1 font-semibold">
            <span>Escape Distance</span>
            <span>{progress}%</span>
          </div>
          <div className="h-2 rounded-full bg-zinc-800 overflow-hidden">
            <div className="h-full bg-emerald-400 transition-all" style={{ width: `${progress}%` }} />
          </div>
        </div>
        <div className="bg-zinc-900/90 border border-zinc-800 rounded-lg p-2">
          <div className="flex justify-between text-zinc-300 mb-1 font-semibold">
            <span className="flex items-center gap-1">
              <Zap className="w-3 h-3 text-amber-400" /> Stamina
            </span>
            <span>{stamina}/{maxStamina}</span>
          </div>
          <div className="h-2 rounded-full bg-zinc-800 overflow-hidden">
            <div className="h-full bg-amber-400 transition-all" style={{ width: `${(stamina / maxStamina) * 100}%` }} />
          </div>
        </div>
      </div>

      {/* 3-Lane Street Dash Arena */}
      <div
        className={`relative h-56 rounded-xl border overflow-hidden select-none transition-colors ${
          hitFlash ? 'border-red-500 bg-red-950/50' : 'border-zinc-700 bg-zinc-950'
        }`}
      >
        <div className="absolute inset-0 grid grid-cols-3">
          {[0, 1, 2].map((l) => (
            <div
              key={l}
              onClick={() => {
                stateRef.current.lane = l;
                setLane(l);
              }}
              className="border-r last:border-r-0 border-dashed border-zinc-800/90 cursor-pointer"
            />
          ))}
        </div>

        {/* Obstacles */}
        {obstacles.map((ob, idx) => (
          <div
            key={`${ob.lane}-${idx}-${Math.round(ob.y)}`}
            className="absolute w-10 h-10 -ml-5 -mt-5 flex items-center justify-center text-xl pointer-events-none"
            style={{
              left: `${ob.lane * 33.33 + 16.66}%`,
              top: `${ob.y}%`,
            }}
          >
            {ob.kind === 'cone' ? '🚧' : ob.kind === 'puddle' ? '💧' : '🛒'}
          </div>
        ))}

        {/* Player Sprinter */}
        <div
          className="absolute bottom-4 w-11 h-11 -ml-5.5 rounded-full bg-emerald-500 text-zinc-950 border-2 border-white flex items-center justify-center font-black text-lg shadow-lg transition-all duration-100 pointer-events-none"
          style={{ left: `${lane * 33.33 + 16.66}%` }}
        >
          🏃
        </div>

        <div className="absolute top-2 left-2 px-2 py-0.5 rounded bg-black/70 text-[10px] text-zinc-300 font-semibold">
          {isCanada ? 'Alley Shortcut' : 'Express Alley'} — Dodge cones & tap SPRINT!
        </div>
      </div>

      {/* Controls (>= 44px touch targets) */}
      <div className="grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={() => moveLane(-1)}
          className="min-h-[46px] rounded-xl bg-zinc-800 hover:bg-zinc-700 text-white font-bold text-sm border border-zinc-700 cursor-pointer"
        >
          ← Left
        </button>
        <button
          type="button"
          onClick={triggerSprint}
          disabled={stamina < 8}
          className="min-h-[46px] rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-45 text-zinc-950 font-black text-sm shadow-md cursor-pointer"
        >
          ⚡ SPRINT
        </button>
        <button
          type="button"
          onClick={() => moveLane(1)}
          className="min-h-[46px] rounded-xl bg-zinc-800 hover:bg-zinc-700 text-white font-bold text-sm border border-zinc-700 cursor-pointer"
        >
          Right →
        </button>
      </div>

      <button
        type="button"
        onClick={onAbort}
        className="w-full py-2 text-xs font-semibold text-zinc-400 hover:text-white transition-colors cursor-pointer"
      >
        Stop Running & Step Back
      </button>
    </div>
  );
};

interface StreetFootballMinigameProps {
  opponentTeam: string;
  venueName: string;
  difficulty: 1 | 2 | 3;
  durationSecs: number;
  prizeLabel: string;
  onComplete: (result: { won: boolean; playerScore: number; opponentScore: number }) => void;
  onAbort: () => void;
}

export const StreetFootballMinigame: React.FC<StreetFootballMinigameProps> = ({
  opponentTeam,
  venueName,
  difficulty,
  durationSecs,
  prizeLabel,
  onComplete,
  onAbort,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [timeLeft, setTimeLeft] = useState(durationSecs);
  const [scores, setScores] = useState({ home: 0, away: 0 });
  const [banner, setBanner] = useState<string>('Kick-off! Use Arrows / WASD + SHOOT!');

  const keysRef = useRef<Record<string, boolean>>({});
  const stateRef = useRef({
    px: 190,
    py: 200,
    mateX: 115,
    mateY: 165,
    bx: 190,
    by: 160,
    bvx: 0,
    bvy: 0,
    gkX: 190,
    gkDir: 1,
    defX: 190,
    defDir: -1,
    homeScore: 0,
    awayScore: 0,
    timeLeft: durationSecs,
    goalFreeze: 0,
    finished: false,
  });

  const shootOrPass = (isPass = false) => {
    const s = stateRef.current;
    if (s.finished || s.goalFreeze > 0) return;
    const distToBall = Math.hypot(s.px - s.bx, s.py - s.by);
    if (distToBall > 42) {
      // Quick dash toward ball
      const dx = s.bx - s.px;
      const dy = s.by - s.py;
      const len = Math.max(1, Math.hypot(dx, dy));
      s.px += (dx / len) * 20;
      s.py += (dy / len) * 20;
      return;
    }

    if (isPass) {
      const dx = s.mateX - s.bx;
      const dy = s.mateY - s.by;
      const len = Math.max(1, Math.hypot(dx, dy));
      s.bvx = (dx / len) * 230;
      s.bvy = (dy / len) * 230;
      setBanner('Crisp pass to teammate!');
    } else {
      // Aim toward top goal with slight horizontal lead from player position
      const goalTargetX = 190 + (190 - s.px) * 0.25 + (Math.random() - 0.5) * 30;
      const dx = goalTargetX - s.bx;
      const dy = 10 - s.by;
      const len = Math.max(1, Math.hypot(dx, dy));
      const power = difficulty === 1 ? 305 : 285;
      s.bvx = (dx / len) * power;
      s.bvy = (dy / len) * power;
      setBanner('STRIKE!');
    }
  };

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      keysRef.current[e.key.toLowerCase()] = true;
      if (e.key === ' ') {
        e.preventDefault();
        shootOrPass(false);
      } else if (e.key.toLowerCase() === 'p') {
        e.preventDefault();
        shootOrPass(true);
      }
    };
    const up = (e: KeyboardEvent) => {
      keysRef.current[e.key.toLowerCase()] = false;
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 380;
    const H = 250;
    let raf = 0;
    let last = performance.now();
    let timerAcc = 0;

    const gkSpeed = difficulty === 3 ? 132 : difficulty === 2 ? 96 : 64;
    const defSpeed = difficulty === 3 ? 112 : difficulty === 2 ? 82 : 52;

    const resetPositions = () => {
      const s = stateRef.current;
      s.px = 190;
      s.py = 195;
      s.mateX = 105;
      s.mateY = 155;
      s.bx = 190;
      s.by = 148;
      s.bvx = 0;
      s.bvy = 0;
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const s = stateRef.current;
      if (s.finished) return;

      timerAcc += dt;
      if (timerAcc >= 1) {
        timerAcc -= 1;
        s.timeLeft = Math.max(0, s.timeLeft - 1);
        setTimeLeft(s.timeLeft);
        if (s.timeLeft <= 0) {
          s.finished = true;
          onComplete({
            won: s.homeScore > s.awayScore,
            playerScore: s.homeScore,
            opponentScore: s.awayScore,
          });
          return;
        }
      }

      if (s.goalFreeze > 0) {
        s.goalFreeze -= dt;
      } else {
        // Player movement
        const k = keysRef.current;
        let mx = 0;
        let my = 0;
        if (k.arrowleft || k.a) mx -= 1;
        if (k.arrowright || k.d) mx += 1;
        if (k.arrowup || k.w) my -= 1;
        if (k.arrowdown || k.s) my += 1;
        if (mx !== 0 || my !== 0) {
          const l = Math.hypot(mx, my);
          s.px = Math.max(18, Math.min(W - 18, s.px + (mx / l) * 165 * dt));
          s.py = Math.max(24, Math.min(H - 18, s.py + (my / l) * 165 * dt));
        }

        // Teammate supportive drift
        s.mateX += Math.sin(now * 0.002) * 36 * dt;
        s.mateY = Math.max(58, Math.min(185, s.py - 32));

        // Dribble when close to ball
        const distP = Math.hypot(s.px - s.bx, s.py - s.by);
        if (distP < 20) {
          s.bvx = (s.bx - s.px) * 6.5;
          s.bvy = (s.by - s.py) * 6.5 - 25;
        }

        // Teammate automatically feeds forward if ball hits him
        const distMate = Math.hypot(s.mateX - s.bx, s.mateY - s.by);
        if (distMate < 18) {
          s.bvx = (190 - s.mateX) * 2.1;
          s.bvy = -195;
          setBanner('Teammate squares it forward!');
        }

        // Goalkeeper & Defender AI
        s.gkX += s.gkDir * gkSpeed * dt;
        if (s.gkX < 138 || s.gkX > 242) s.gkDir *= -1;

        s.defX += Math.sign(s.bx - s.defX) * defSpeed * dt;
        s.defX = Math.max(48, Math.min(W - 48, s.defX));

        // Opponent block/counter
        const distDef = Math.hypot(s.defX - s.bx, 96 - s.by);
        if (distDef < 19) {
          s.bvx = (Math.random() - 0.5) * 140;
          s.bvy = 185;
          setBanner(`${opponentTeam} defender clears!`);
        }

        const distGk = Math.hypot(s.gkX - s.bx, 24 - s.by);
        if (distGk < 20 && s.bvy < 0) {
          s.bvy = 175;
          s.bvx = (Math.random() - 0.5) * 160;
          setBanner('Keeper parry! Follow up!');
        }

        // Move ball + friction
        s.bx += s.bvx * dt;
        s.by += s.bvy * dt;
        s.bvx *= Math.pow(0.32, dt);
        s.bvy *= Math.pow(0.32, dt);

        // Walls & Goal checks
        if (s.bx < 14 || s.bx > W - 14) {
          s.bvx *= -0.8;
          s.bx = Math.max(14, Math.min(W - 14, s.bx));
        }
        if (s.by < 14) {
          if (s.bx >= 132 && s.bx <= 248) {
            s.homeScore += 1;
            setScores({ home: s.homeScore, away: s.awayScore });
            setBanner('GOOOAAAL! Street pitch erupts!');
            s.goalFreeze = 0.85;
            resetPositions();
          } else {
            s.bvy *= -0.8;
            s.by = 14;
          }
        } else if (s.by > H - 14) {
          if (s.bx >= 136 && s.bx <= 244) {
            s.awayScore += 1;
            setScores({ home: s.homeScore, away: s.awayScore });
            setBanner(`${opponentTeam} sneaks one in!`);
            s.goalFreeze = 0.85;
            resetPositions();
          } else {
            s.bvy *= -0.8;
            s.by = H - 14;
          }
        }
      }

      // Render Turf Pitch
      ctx.fillStyle = '#14532d';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#166534';
      for (let y = 0; y < H; y += 32) {
        if ((y / 32) % 2 === 0) ctx.fillRect(0, y, W, 16);
      }

      // Pitch lines
      ctx.strokeStyle = 'rgba(255,255,255,0.6)';
      ctx.lineWidth = 2;
      ctx.strokeRect(10, 10, W - 20, H - 20);
      ctx.beginPath();
      ctx.moveTo(10, H / 2);
      ctx.lineTo(W - 10, H / 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(W / 2, H / 2, 28, 0, Math.PI * 2);
      ctx.stroke();

      // Goals (top = opponent, bottom = yours)
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(132, 4, 116, 10);
      ctx.fillRect(136, H - 14, 108, 10);

      // Goalkeeper & Defender (blue)
      ctx.fillStyle = '#3b82f6';
      ctx.beginPath();
      ctx.arc(s.gkX, 24, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(s.defX, 96, 10, 0, Math.PI * 2);
      ctx.fill();

      // Teammate (emerald)
      ctx.fillStyle = '#34d399';
      ctx.beginPath();
      ctx.arc(s.mateX, s.mateY, 9, 0, Math.PI * 2);
      ctx.fill();

      // Player (amber with white ring)
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(s.px, s.py, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Ball
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(s.bx, s.by, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [difficulty, opponentTeam, onComplete]);

  const holdKey = (k: string, down: boolean) => {
    keysRef.current[k] = down;
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between bg-zinc-900/95 border border-zinc-800 rounded-xl px-3 py-2">
        <div>
          <div className="text-[11px] text-zinc-400 font-semibold">{venueName}</div>
          <div className="text-sm font-black text-white flex items-center gap-2">
            <span className="text-emerald-400">YOU {scores.home}</span>
            <span className="text-zinc-500">–</span>
            <span className="text-sky-400">{scores.away} {opponentTeam}</span>
          </div>
        </div>
        <div className="text-right">
          <div className="text-[10px] text-amber-300 font-bold flex items-center justify-end gap-1">
            <Trophy className="w-3 h-3" /> {prizeLabel}
          </div>
          <div className="text-sm font-black text-white tabular-nums">{timeLeft}s</div>
        </div>
      </div>

      <div className="text-xs text-center font-bold text-emerald-300">{banner}</div>

      <div className="flex justify-center">
        <canvas
          ref={canvasRef}
          width={380}
          height={250}
          className="w-full max-w-[380px] rounded-xl border border-emerald-700/60 shadow-lg bg-emerald-950"
        />
      </div>

      {/* Responsive D-pad + Shoot/Pass Controls */}
      <div className="flex items-center justify-between gap-2">
        <div className="grid grid-cols-3 gap-1.5 w-44">
          <div />
          <button
            type="button"
            onPointerDown={() => holdKey('arrowup', true)}
            onPointerUp={() => holdKey('arrowup', false)}
            onPointerLeave={() => holdKey('arrowup', false)}
            className="min-h-[44px] rounded-lg bg-zinc-800 active:bg-emerald-600 text-white font-bold text-sm border border-zinc-700"
          >
            ▲
          </button>
          <div />
          <button
            type="button"
            onPointerDown={() => holdKey('arrowleft', true)}
            onPointerUp={() => holdKey('arrowleft', false)}
            onPointerLeave={() => holdKey('arrowleft', false)}
            className="min-h-[44px] rounded-lg bg-zinc-800 active:bg-emerald-600 text-white font-bold text-sm border border-zinc-700"
          >
            ◀
          </button>
          <button
            type="button"
            onPointerDown={() => holdKey('arrowdown', true)}
            onPointerUp={() => holdKey('arrowdown', false)}
            onPointerLeave={() => holdKey('arrowdown', false)}
            className="min-h-[44px] rounded-lg bg-zinc-800 active:bg-emerald-600 text-white font-bold text-sm border border-zinc-700"
          >
            ▼
          </button>
          <button
            type="button"
            onPointerDown={() => holdKey('arrowright', true)}
            onPointerUp={() => holdKey('arrowright', false)}
            onPointerLeave={() => holdKey('arrowright', false)}
            className="min-h-[44px] rounded-lg bg-zinc-800 active:bg-emerald-600 text-white font-bold text-sm border border-zinc-700"
          >
            ▶
          </button>
        </div>

        <div className="flex flex-col gap-2 flex-1">
          <button
            type="button"
            onClick={() => shootOrPass(false)}
            className="min-h-[46px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-black text-sm shadow-md cursor-pointer"
          >
            ⚽ SHOOT (Space)
          </button>
          <button
            type="button"
            onClick={() => shootOrPass(true)}
            className="min-h-[44px] rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs cursor-pointer"
          >
            Pass to Mate (P)
          </button>
        </div>
      </div>

      <button
        type="button"
        onClick={onAbort}
        className="w-full py-1.5 text-xs font-semibold text-zinc-400 hover:text-white flex items-center justify-center gap-1 cursor-pointer"
      >
        <Shield className="w-3.5 h-3.5" /> Sub Off & Leave Match
      </button>
    </div>
  );
};
