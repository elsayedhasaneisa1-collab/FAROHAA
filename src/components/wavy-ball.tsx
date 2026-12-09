"use client";

import { usePathname } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { playSound } from "@/lib/sound";

const HIDDEN_PREFIXES = ["/dashboard", "/g/"];

function wavyPath(radius: number, amplitude: number, waves: number) {
  const points: string[] = [];
  const steps = 200;
  for (let i = 0; i < steps; i++) {
    const angle = (i / steps) * Math.PI * 2;
    const r = radius + amplitude * Math.sin(angle * waves);
    points.push(`${(50 + r * Math.cos(angle)).toFixed(2)} ${(50 + r * Math.sin(angle)).toFixed(2)}`);
  }
  return `M${points.join("L")}Z`;
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** A half-hidden wavy ball peeking from the top-left edge. Rolls out on hover, can be dragged, springs back. */
export function WavyBall() {
  const pathname = usePathname();
  const hidden = HIDDEN_PREFIXES.some((prefix) => pathname.startsWith(prefix));
  const ballRef = useRef<HTMLButtonElement>(null);
  const spinRef = useRef<SVGSVGElement>(null);
  const sim = useRef({ x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0, rot: 0, dragging: false, hover: false, startX: 0, startY: 0, lastBoing: 0, moved: 0 });
  const [pressed, setPressed] = useState(false);
  const [tucked, setTucked] = useState(false);
  const paths = useMemo(() => ({ outer: wavyPath(44, 3.4, 14), inner: wavyPath(27, 2.4, 10) }), []);

  useEffect(() => {
    const onScroll = () => setTucked(window.scrollY > 140);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (hidden) return;
    const s = sim.current;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.032, (now - last) / 1000);
      last = now;
      const stiffness = s.dragging ? 280 : 150;
      const damping = s.dragging ? 26 : 10.5;
      s.vx += ((s.tx - s.x) * stiffness - s.vx * damping) * dt;
      s.vy += ((s.ty - s.y) * stiffness - s.vy * damping) * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.rot += (reduceMotion ? 0 : 16) * dt + s.vx * dt * 0.9;
      if (ballRef.current) ballRef.current.style.transform = `translate3d(${s.x}px, ${s.y}px, 0)`;
      if (spinRef.current) spinRef.current.style.transform = `rotate(${s.rot}deg)`;
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [hidden]);

  if (hidden) return null;

  const size = () => ballRef.current?.offsetWidth ?? 120;

  function onPointerDown(event: PointerEvent<HTMLButtonElement>) {
    const s = sim.current;
    s.dragging = true;
    s.moved = 0;
    s.startX = event.clientX - s.x;
    s.startY = event.clientY - s.y;
    event.currentTarget.setPointerCapture(event.pointerId);
    setPressed(true);
    playSound("pop");
  }

  function onPointerMove(event: PointerEvent<HTMLButtonElement>) {
    const s = sim.current;
    if (!s.dragging) return;
    const nextX = clamp(event.clientX - s.startX, -size() * 0.1, size() * 0.8);
    const nextY = clamp(event.clientY - s.startY, -80, 80);
    s.moved += Math.abs(nextX - s.tx) + Math.abs(nextY - s.ty);
    s.tx = nextX;
    s.ty = nextY;
  }

  function release(event: PointerEvent<HTMLButtonElement>) {
    const s = sim.current;
    if (!s.dragging) return;
    s.dragging = false;
    setPressed(false);
    if (s.moved < 6) {
      // A simple tap: bounce out and back.
      s.vx += 520;
      s.vy -= 260;
    }
    s.tx = s.hover ? size() * 0.3 : 0;
    s.ty = 0;
    playSound("boing");
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // Capture may already be gone.
    }
  }

  function onPointerEnter(event: PointerEvent<HTMLButtonElement>) {
    if (event.pointerType !== "mouse") return;
    const s = sim.current;
    s.hover = true;
    if (s.dragging) return;
    s.tx = size() * 0.3;
    const now = performance.now();
    if (now - s.lastBoing > 700) {
      s.lastBoing = now;
      playSound("boing");
    }
  }

  function onPointerLeave(event: PointerEvent<HTMLButtonElement>) {
    if (event.pointerType !== "mouse") return;
    const s = sim.current;
    s.hover = false;
    if (!s.dragging) {
      s.tx = 0;
      s.ty = 0;
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    sim.current.vx += 520;
    sim.current.vy -= 260;
    playSound("boing");
  }

  return (
    <div className="pointer-events-none fixed inset-x-0 -top-1.5 z-30 h-[260px] overflow-hidden sm:h-[300px] lg:top-2 lg:h-[330px]">
      <div
        className={`wavy-host pointer-events-none absolute left-0 top-20 ${tucked ? "-translate-x-[76%]" : "-translate-x-1/2"}`}
      >
      <button
        ref={ballRef}
        type="button"
        data-sound="none"
        aria-label="كرة فرحة تفاعلية، اسحبها أو دوس عليها"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={release}
        onPointerCancel={release}
        onPointerEnter={onPointerEnter}
        onPointerLeave={onPointerLeave}
        onKeyDown={onKeyDown}
        className="pointer-events-auto block size-24 cursor-grab touch-none select-none rounded-full outline-offset-8 active:cursor-grabbing sm:size-32 lg:size-40"
      >
        <span className={`wavy-squish ${pressed ? "pressed" : ""}`}>
          <svg ref={spinRef} viewBox="0 0 100 100" className="block size-full drop-shadow-[6px_6px_0_#151311]" aria-hidden="true">
            <path d={paths.outer} fill="#FF5A36" stroke="#151311" strokeWidth="2.6" strokeLinejoin="round" />
            <path d={paths.inner} fill="#D9FF4F" stroke="#151311" strokeWidth="2.2" strokeLinejoin="round" />
            <circle cx="50" cy="50" r="12" fill="#151311" />
            <circle cx="46" cy="46" r="3.4" fill="#F6F1E7" stroke="#151311" strokeWidth="1.6" />
            <circle cx="72" cy="31" r="3" fill="#F6F1E7" stroke="#151311" strokeWidth="1.6" />
          </svg>
        </span>
      </button>
      </div>
    </div>
  );
}
