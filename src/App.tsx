/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Play, RotateCcw, Trophy, Zap, Info } from 'lucide-react';

// --- Constants & Types ---

const GRAVITY = 0.6;
const MIN_JUMP_FORCE = -8;
const MAX_JUMP_FORCE = -14;
const PLAYER_SPEED = 6;
const PLATFORM_WIDTH = 180;
const PLATFORM_HEIGHT = 24;
const CANVAS_WIDTH = 1000;
const CANVAS_HEIGHT = 600;

type GameState = 'START' | 'PLAYING' | 'GAMEOVER';

interface Platform {
  x: number;
  y: number;
  width: number;
  height: number;
  type: 'STABLE' | 'BLINKING' | 'FADING' | 'DELAYED' | 'MOVING';
  opacity: number;
  fadeDirection: number;
  blinkTimer: number;
  active: boolean;
  color: string;
  moveRange?: number;
  moveSpeed?: number;
  initialY?: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
  size: number;
  glow?: boolean;
}

interface TrailPoint {
  x: number;
  y: number;
  opacity: number;
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [gameState, setGameState] = useState<GameState>('START');
  const [score, setScore] = useState(0);
  const [highScore, setHighScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [showTutorial, setShowTutorial] = useState(false);

  // Game Engine Refs
  const requestRef = useRef<number>(null);
  const playerRef = useRef({
    x: 100,
    y: 300,
    vy: 0,
    width: 32,
    height: 32,
    isGrounded: false,
    jumpCount: 0,
    jumpHoldTime: 0,
    isJumping: false,
  });
  const platformsRef = useRef<Platform[]>([]);
  const particlesRef = useRef<Particle[]>([]);
  const trailRef = useRef<TrailPoint[]>([]);
  const cameraRef = useRef({ x: 0, shake: 0 });
  const lastTimeRef = useRef<number>(0);
  const frameCountRef = useRef(0);

  const initGame = useCallback(() => {
    playerRef.current = {
      x: 100,
      y: 300,
      vy: 0,
      width: 32,
      height: 32,
      isGrounded: false,
      jumpCount: 0,
      jumpHoldTime: 0,
      isJumping: false,
    };
    cameraRef.current = { x: 0, shake: 0 };
    platformsRef.current = [
      {
        x: 50,
        y: 450,
        width: 400,
        height: PLATFORM_HEIGHT,
        type: 'STABLE',
        opacity: 1,
        fadeDirection: 0,
        blinkTimer: 0,
        active: true,
        color: '#00f2ff',
      },
    ];
    particlesRef.current = [];
    trailRef.current = [];
    setScore(0);
    setCombo(0);
    setMaxCombo(0);
    
    for (let i = 1; i < 6; i++) {
      generatePlatform(platformsRef.current[platformsRef.current.length - 1]);
    }
  }, []);

  const generatePlatform = (lastPlatform: Platform) => {
    const gap = 120 + Math.random() * 180;
    const yOffset = (Math.random() - 0.5) * 200;
    const newY = Math.max(150, Math.min(500, lastPlatform.y + yOffset));
    
    const types: Platform['type'][] = ['STABLE', 'BLINKING', 'FADING', 'DELAYED', 'MOVING'];
    const type = types[Math.floor(Math.random() * types.length)];
    
    const colors = ['#00f2ff', '#ff00ff', '#7000ff', '#00ffaa', '#ffaa00'];
    const color = colors[Math.floor(Math.random() * colors.length)];

    const platform: Platform = {
      x: lastPlatform.x + lastPlatform.width + gap,
      y: newY,
      width: PLATFORM_WIDTH + Math.random() * 100,
      height: PLATFORM_HEIGHT,
      type,
      opacity: type === 'DELAYED' ? 0 : 1,
      fadeDirection: type === 'FADING' ? -1 : 0,
      blinkTimer: 0,
      active: type !== 'DELAYED',
      color,
    };

    if (type === 'MOVING') {
      platform.initialY = newY;
      platform.moveRange = 50 + Math.random() * 50;
      platform.moveSpeed = 0.02 + Math.random() * 0.03;
    }

    platformsRef.current.push(platform);
  };

  const createParticles = (x: number, y: number, color: string, count: number, glow = false) => {
    for (let i = 0; i < count; i++) {
      particlesRef.current.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 12,
        vy: (Math.random() - 0.5) * 12,
        life: 1,
        color,
        size: Math.random() * 5 + 2,
        glow,
      });
    }
  };

  const handleJumpStart = useCallback(() => {
    if (gameState !== 'PLAYING') return;
    const player = playerRef.current;
    if (player.jumpCount < 2) {
      player.isJumping = true;
      player.jumpHoldTime = 0;
      player.vy = MIN_JUMP_FORCE;
      player.isGrounded = false;
      player.jumpCount++;
      createParticles(player.x + player.width / 2, player.y + player.height, '#00f2ff', 15, true);
    }
  }, [gameState]);

  const handleJumpEnd = useCallback(() => {
    playerRef.current.isJumping = false;
  }, []);

  const update = (time: number) => {
    if (gameState !== 'PLAYING') return;

    const deltaTime = time - lastTimeRef.current;
    lastTimeRef.current = time;
    frameCountRef.current++;

    const player = playerRef.current;
    const platforms = platformsRef.current;
    const camera = cameraRef.current;

    // 1. Player Physics & Jump Logic
    if (player.isJumping && player.jumpHoldTime < 15) {
      player.vy += (MAX_JUMP_FORCE - MIN_JUMP_FORCE) / 15;
      player.jumpHoldTime++;
    }

    player.vy += GRAVITY;
    player.y += player.vy;
    player.x += PLAYER_SPEED + (combo * 0.1); // Speed up with combo
    camera.x = player.x - 200;
    if (camera.shake > 0) camera.shake *= 0.9;

    // 2. Trail
    if (frameCountRef.current % 2 === 0) {
      trailRef.current.unshift({ x: player.x + player.width / 2, y: player.y + player.height / 2, opacity: 1 });
      if (trailRef.current.length > 30) trailRef.current.pop();
    }
    trailRef.current.forEach(p => p.opacity -= 0.04);

    // 3. Collision & Platform Dynamics
    let groundedThisFrame = false;
    platforms.forEach(platform => {
      // Update platform dynamics
      if (platform.type === 'MOVING' && platform.initialY !== undefined) {
        platform.y = platform.initialY + Math.sin(frameCountRef.current * platform.moveSpeed!) * platform.moveRange!;
      } else if (platform.type === 'BLINKING') {
        platform.blinkTimer += 1;
        if (platform.blinkTimer > 80) {
          platform.active = !platform.active;
          platform.blinkTimer = 0;
          platform.opacity = platform.active ? 1 : 0.15;
        }
      } else if (platform.type === 'FADING') {
        platform.opacity += platform.fadeDirection * 0.008;
        if (platform.opacity <= 0.1) platform.fadeDirection = 1;
        if (platform.opacity >= 1) platform.fadeDirection = -1;
        platform.active = platform.opacity > 0.25;
      } else if (platform.type === 'DELAYED') {
        const dist = platform.x - player.x;
        if (dist < 500 && !platform.active) {
          platform.opacity += 0.04;
          if (platform.opacity >= 1) {
            platform.opacity = 1;
            platform.active = true;
          }
        }
      }

      // Check collision
      if (platform.active &&
          player.x + player.width > platform.x &&
          player.x < platform.x + platform.width &&
          player.y + player.height > platform.y &&
          player.y + player.height < platform.y + platform.height + player.vy + 1 &&
          player.vy >= 0) {
        
        if (!player.isGrounded) {
          // Landing feedback
          camera.shake = 5;
          createParticles(player.x + player.width / 2, platform.y, platform.color, 8);
          setCombo(c => {
            const next = c + 1;
            if (next > maxCombo) setMaxCombo(next);
            return next;
          });
        }

        player.y = platform.y - player.height;
        player.vy = 0;
        player.isGrounded = true;
        player.jumpCount = 0;
        groundedThisFrame = true;
      }
    });

    if (!groundedThisFrame && player.isGrounded) {
      player.isGrounded = false;
    }

    // 4. Generation & Cleanup
    if (platforms[platforms.length - 1].x - player.x < 1200) {
      generatePlatform(platforms[platforms.length - 1]);
    }
    if (platforms[0].x + platforms[0].width < camera.x - 300) {
      platforms.shift();
      setScore(s => s + 1);
    }

    // 5. Particles
    particlesRef.current.forEach(p => {
      p.x += p.vx;
      p.y += p.vy;
      p.life -= 0.025;
    });
    particlesRef.current = particlesRef.current.filter(p => p.life > 0);

    // 6. Game Over Check
    if (player.y > CANVAS_HEIGHT + 150) {
      setGameState('GAMEOVER');
      setCombo(0);
    }

    draw();
    requestRef.current = requestAnimationFrame(update);
  };

  const draw = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const camera = cameraRef.current;
    const shakeX = (Math.random() - 0.5) * camera.shake;
    const shakeY = (Math.random() - 0.5) * camera.shake;

    ctx.save();
    ctx.translate(shakeX, shakeY);

    // Clear
    ctx.fillStyle = '#050508';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Background Grid
    ctx.strokeStyle = 'rgba(0, 242, 255, 0.03)';
    ctx.lineWidth = 1;
    const gridSize = 60;
    const offsetX = -(camera.x * 0.4) % gridSize;
    for (let x = offsetX; x < canvas.width; x += gridSize) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, canvas.height); ctx.stroke();
    }
    const offsetY = (frameCountRef.current * 0.2) % gridSize;
    for (let y = offsetY; y < canvas.height; y += gridSize) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(canvas.width, y); ctx.stroke();
    }

    // Draw Trail
    if (trailRef.current.length > 1) {
      ctx.beginPath();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      trailRef.current.forEach((p, i) => {
        ctx.globalAlpha = p.opacity * 0.6;
        ctx.strokeStyle = '#00f2ff';
        ctx.lineWidth = 14 * (1 - i / trailRef.current.length);
        if (i === 0) ctx.moveTo(p.x - camera.x, p.y);
        else ctx.lineTo(p.x - camera.x, p.y);
      });
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Draw Platforms
    platformsRef.current.forEach(p => {
      const x = p.x - camera.x;
      if (x + p.width < 0 || x > canvas.width) return;

      ctx.save();
      ctx.globalAlpha = p.opacity;
      ctx.shadowBlur = 20 * p.opacity;
      ctx.shadowColor = p.color;
      
      const gradient = ctx.createLinearGradient(x, p.y, x, p.y + p.height);
      gradient.addColorStop(0, p.color);
      gradient.addColorStop(1, 'rgba(0,0,0,0.8)');
      ctx.fillStyle = gradient;
      
      // Rounded rect
      const r = 8;
      ctx.beginPath();
      ctx.roundRect(x, p.y, p.width, p.height, r);
      ctx.fill();

      // Top Highlight
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 3;
      ctx.globalAlpha = p.opacity * 0.4;
      ctx.beginPath();
      ctx.moveTo(x + r, p.y + 3);
      ctx.lineTo(x + p.width - r, p.y + 3);
      ctx.stroke();

      ctx.restore();
    });

    // Draw Player
    const player = playerRef.current;
    ctx.save();
    ctx.shadowBlur = 25;
    ctx.shadowColor = '#00f2ff';
    ctx.fillStyle = '#fff';
    
    ctx.translate(player.x - camera.x + player.width / 2, player.y + player.height / 2);
    ctx.rotate(player.x * 0.04);
    
    // Sleek square with inner detail
    ctx.fillRect(-player.width / 2, -player.height / 2, player.width, player.height);
    ctx.strokeStyle = '#00f2ff';
    ctx.lineWidth = 4;
    ctx.strokeRect(-player.width / 2 + 6, -player.height / 2 + 6, player.width - 12, player.height - 12);
    
    ctx.restore();

    // Draw Particles
    particlesRef.current.forEach(p => {
      ctx.save();
      ctx.globalAlpha = p.life;
      if (p.glow) {
        ctx.shadowBlur = 10;
        ctx.shadowColor = p.color;
      }
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x - camera.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });

    ctx.restore();
  };

  const startGame = () => {
    initGame();
    setGameState('PLAYING');
  };

  // --- Effects ---

  useEffect(() => {
    if (gameState === 'PLAYING') {
      lastTimeRef.current = performance.now();
      requestRef.current = requestAnimationFrame(update);
    } else {
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
    }
    return () => {
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
    };
  }, [gameState]);

  useEffect(() => {
    if (score > highScore) setHighScore(score);
  }, [score, highScore]);

  return (
    <div className="relative w-full h-screen bg-[#050508] flex items-center justify-center overflow-hidden font-sans text-white select-none">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_50%,rgba(0,242,255,0.08),transparent_80%)]" />
      
      <div className="relative w-full max-w-5xl aspect-[16/9] bg-black/60 rounded-3xl overflow-hidden border border-white/10 shadow-[0_0_100px_rgba(0,242,255,0.05)]">
        <canvas
          ref={canvasRef}
          width={CANVAS_WIDTH}
          height={CANVAS_HEIGHT}
          className="w-full h-full cursor-pointer"
          onMouseDown={(e) => { e.preventDefault(); handleJumpStart(); }}
          onMouseUp={handleJumpEnd}
          onTouchStart={(e) => { e.preventDefault(); handleJumpStart(); }}
          onTouchEnd={handleJumpEnd}
        />

        {/* UI Overlay */}
        <div className="absolute inset-0 pointer-events-none p-10 flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <div className="flex flex-col gap-2">
              <div className="text-[10px] font-mono text-cyan-400/50 tracking-[0.3em] uppercase">Phase Distance</div>
              <div className="text-5xl font-black tracking-tighter tabular-nums text-white flex items-baseline gap-2">
                {score.toString().padStart(4, '0')}
                <span className="text-xs font-mono text-white/20">KM</span>
              </div>
            </div>
            
            <div className="flex flex-col items-end gap-2">
              <div className="text-[10px] font-mono text-purple-400/50 tracking-[0.3em] uppercase">Peak Record</div>
              <div className="text-2xl font-black tracking-tighter tabular-nums text-white/70">
                {highScore.toString().padStart(4, '0')}
              </div>
            </div>
          </div>

          <div className="flex justify-center">
            <AnimatePresence>
              {combo > 1 && (
                <motion.div
                  initial={{ scale: 0.5, opacity: 0, y: 20 }}
                  animate={{ scale: 1, opacity: 1, y: 0 }}
                  exit={{ scale: 1.5, opacity: 0 }}
                  key={combo}
                  className="flex flex-col items-center"
                >
                  <div className="text-6xl font-black italic text-cyan-400 drop-shadow-[0_0_20px_rgba(0,242,255,0.5)]">
                    x{combo}
                  </div>
                  <div className="text-[10px] font-mono text-cyan-400/60 tracking-[0.5em] uppercase">Combo Streak</div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <div className="flex justify-between items-end">
            <div className="flex gap-6">
              <div className="px-5 py-3 bg-white/5 backdrop-blur-xl rounded-2xl border border-white/10 flex items-center gap-4">
                <div className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse shadow-[0_0_10px_rgba(0,242,255,1)]" />
                <span className="text-xs font-mono font-bold tracking-widest text-white/80 uppercase">Engine: Stable</span>
              </div>
            </div>
            
            <div className="flex items-center gap-4">
              <button 
                className="pointer-events-auto w-12 h-12 bg-white/5 hover:bg-white/10 rounded-2xl transition-all flex items-center justify-center border border-white/5"
                onClick={() => setShowTutorial(!showTutorial)}
              >
                <Info className="w-5 h-5 text-white/40" />
              </button>
            </div>
          </div>
        </div>

        {/* Screens */}
        <AnimatePresence>
          {gameState === 'START' && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-[#050508]/90 backdrop-blur-md flex flex-col items-center justify-center p-12 text-center"
            >
              <motion.div
                initial={{ y: 30, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                className="relative mb-16"
              >
                <div className="absolute -inset-10 bg-cyan-500/20 blur-[100px] rounded-full" />
                <h1 className="relative text-8xl font-black italic tracking-tighter bg-gradient-to-b from-white via-white to-cyan-900 bg-clip-text text-transparent">
                  NEON JUMPER
                </h1>
                <div className="mt-2 text-[10px] font-mono text-cyan-400 tracking-[1em] uppercase opacity-50">Flow State Protocol</div>
              </motion.div>
              
              <motion.button
                whileHover={{ scale: 1.05, y: -5 }}
                whileTap={{ scale: 0.95 }}
                onClick={startGame}
                className="group relative px-16 py-6 bg-white rounded-2xl font-black text-black tracking-[0.2em] uppercase flex items-center gap-4 overflow-hidden transition-all hover:shadow-[0_0_50px_rgba(255,255,255,0.3)]"
              >
                <Play className="w-6 h-6 fill-current" />
                <span>Initiate</span>
              </motion.button>

              <motion.div 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.5 }}
                className="mt-20 flex gap-12 text-white/20 text-[10px] font-mono tracking-[0.3em] uppercase"
              >
                <div className="flex flex-col gap-2">
                  <span className="text-white/40">Jump</span>
                  <span className="px-3 py-1 bg-white/5 rounded-lg border border-white/5 text-white/60">Space / Click</span>
                </div>
                <div className="flex flex-col gap-2">
                  <span className="text-white/40">Height</span>
                  <span className="px-3 py-1 bg-white/5 rounded-lg border border-white/5 text-white/60">Hold Input</span>
                </div>
              </motion.div>
            </motion.div>
          )}

          {gameState === 'GAMEOVER' && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-red-950/20 backdrop-blur-xl flex flex-col items-center justify-center p-12 text-center"
            >
              <motion.div
                initial={{ scale: 0.9, opacity: 0, y: 20 }}
                animate={{ scale: 1, opacity: 1, y: 0 }}
                className="bg-[#0a0a0f] p-16 rounded-[2.5rem] border border-white/10 shadow-[0_0_100px_rgba(0,0,0,0.5)] max-w-md w-full"
              >
                <div className="w-20 h-20 bg-red-500/10 rounded-3xl flex items-center justify-center mx-auto mb-8 border border-red-500/20">
                  <RotateCcw className="w-10 h-10 text-red-500" />
                </div>
                <h2 className="text-4xl font-black italic tracking-tighter mb-2 text-white">SYSTEM CRASH</h2>
                <p className="text-white/30 font-mono text-xs mb-12 tracking-widest uppercase">Emergency Reboot Required</p>
                
                <div className="grid grid-cols-2 gap-6 mb-12">
                  <div className="text-left">
                    <div className="text-[10px] text-white/20 uppercase tracking-widest mb-1">Distance</div>
                    <div className="text-4xl font-black tabular-nums">{score}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-[10px] text-white/20 uppercase tracking-widest mb-1">Peak Combo</div>
                    <div className="text-4xl font-black tabular-nums text-cyan-400">{maxCombo}</div>
                  </div>
                </div>

                <button
                  onClick={startGame}
                  className="w-full py-6 bg-cyan-500 text-black rounded-2xl font-black tracking-[0.2em] uppercase flex items-center justify-center gap-4 hover:bg-white transition-all hover:shadow-[0_0_30px_rgba(6,182,212,0.4)]"
                >
                  Re-Initiate
                </button>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Tutorial Modal */}
        <AnimatePresence>
          {showTutorial && (
            <motion.div
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 20 }}
              className="absolute top-1/2 right-10 -translate-y-1/2 w-80 bg-black/90 backdrop-blur-2xl p-10 rounded-[2rem] border border-white/10 z-50 pointer-events-auto shadow-2xl"
            >
              <div className="flex justify-between items-center mb-8">
                <h3 className="text-xl font-black italic tracking-tighter">INTEL</h3>
                <button onClick={() => setShowTutorial(false)} className="w-8 h-8 flex items-center justify-center bg-white/5 rounded-full text-white/40 hover:text-white transition-colors">✕</button>
              </div>
              <div className="space-y-6">
                {[
                  { label: 'Stable', color: 'bg-cyan-400', desc: 'Standard platform. Reliable.' },
                  { label: 'Blinking', color: 'bg-purple-500', desc: 'Phases in/out. Watch the beat.' },
                  { label: 'Fading', color: 'bg-pink-500', desc: 'Slow opacity shift. Stay alert.' },
                  { label: 'Moving', color: 'bg-orange-400', desc: 'Vertical oscillation. Track the arc.' },
                  { label: 'Delayed', color: 'bg-white', desc: 'Appears on approach. Trust the flow.' },
                ].map((item) => (
                  <div key={item.label} className="flex gap-5 group">
                    <div className={`w-10 h-10 rounded-xl ${item.color} shadow-[0_0_15px_rgba(255,255,255,0.1)] flex-shrink-0 group-hover:scale-110 transition-transform`} />
                    <div className="text-sm">
                      <div className="font-black italic tracking-tight uppercase text-white/90">{item.label}</div>
                      <div className="text-white/40 text-[11px] leading-tight mt-1">{item.desc}</div>
                    </div>
                  </div>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <KeyboardHandler onJumpStart={handleJumpStart} onJumpEnd={handleJumpEnd} />
    </div>
  );
}

function KeyboardHandler({ onJumpStart, onJumpEnd }: { onJumpStart: () => void, onJumpEnd: () => void }) {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'ArrowUp') {
        e.preventDefault();
        if (!e.repeat) onJumpStart();
      }
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'ArrowUp') {
        onJumpEnd();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [onJumpStart, onJumpEnd]);
  return null;
}

