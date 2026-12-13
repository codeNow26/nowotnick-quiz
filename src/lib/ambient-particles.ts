import { createClassicAmbientFlow } from "./classic-ambient-flow";
import { createAurora } from "./sky-atmosphere";
import { createSkyEvents } from "./sky-events";

/** Seeded light events relocate only while fully invisible. No per-frame randomness. */
export interface LightParticle {
  x: number;
  y: number;
  radius: number;
  offset: number;
  period: number;
  events: { start: number; duration: number; strength: number; x: number; y: number }[];
  tint: string;
}
export function createLightParticles(): LightParticle[] {
  let seed = 7319;
  const anchorRandom = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  return Array.from({ length: 32 }, (_, i) => {
    // Consume the former CSS field's seeded values to preserve its exact anchors.
    const x = 0.03 + anchorRandom() * 0.94,
      y = 0.03 + anchorRandom() * 0.94;
    if (i % 9 !== 0) anchorRandom();
    anchorRandom();
    anchorRandom();
    anchorRandom();
    if (i % 9 !== 0) {
      anchorRandom();
      anchorRandom();
    }
    let motionSeed = 1907 + i * 7919;
    const random = () => {
      motionSeed = (motionSeed * 16807) % 2147483647;
      return (motionSeed - 1) / 2147483646;
    };
    const radius = 0.45 + random() * 0.35;
    const events: LightParticle["events"] = [];
    let period = 0;
    for (let event = 0; event < 8; event++) {
      period += 4 + random() * 10;
      const duration = 1.8 + random() * 1.2;
      events.push({
        start: period,
        duration,
        strength: 0.8 + random() * 0.2,
        x: 0.025 + random() * 0.95,
        y: 0.025 + random() * 0.95,
      });
      period += duration;
    }
    period += 8 + random() * 12;
    return {
      x,
      y,
      radius,
      events,
      period,
      offset: random() * period,
      tint: i % 7 === 0 ? "187,215,255" : i % 3 === 0 ? "220,210,255" : "242,244,255",
    };
  });
}
export function particleSample(p: LightParticle, time: number) {
  const local = (time + p.offset) % p.period;
  let sparkle = 0;
  let x = p.x,
    y = p.y;
  for (const event of p.events) {
    if (local >= event.start && local <= event.start + event.duration) {
      x = event.x;
      y = event.y;
      // Zero slope at both ends, no blinking or visible cycle boundary.
      sparkle = Math.sin((Math.PI * (local - event.start)) / event.duration) ** 2 * event.strength;
      break;
    }
  }
  return { dx: 0, dy: 0, alpha: 0.3, sparkle, x, y };
}

export function particleBudget(width: number, height: number, cores = 8) {
  return Math.min(width <= 640 ? 16 : width * height < 1100000 ? 24 : 32, cores <= 4 ? 24 : 32);
}
export function canvasDpr(width: number, height: number, dpr: number) {
  return Math.min(Math.max(dpr, 1), 1.5, Math.sqrt(4000000 / Math.max(1, width * height)));
}

/** One rAF loop, paused when hidden, covered, or reduced-motion is requested. */
export function startParticleCanvas(
  canvas: HTMLCanvasElement,
  aurora: HTMLCanvasElement | null = null,
): () => void {
  const ctx = canvas.getContext("2d", { alpha: true });
  if (!ctx) return () => {};
  const particles = createLightParticles();
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  let width = 1,
    height = 1,
    count = 16,
    frame = 0,
    last: number | null = null,
    elapsed = 0,
    disposed = false,
    covered = false;
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
  const skyEvents = createSkyEvents();
  const paintAurora = aurora && createAurora(aurora);
  const classicFlow = createClassicAmbientFlow();
  let classicLobby: HTMLElement | null = null;
  let pressed: { x: number; y: number } | undefined;
  let targetX = 0,
    targetY = 0,
    depthX = 0,
    depthY = 0;
  const center = () => {
    targetX = 0;
    targetY = 0;
  };
  const releaseDepth = () => {
    center();
    classicFlow.steer();
  };
  const resetPointer = () => {
    releaseDepth();
    pressed = undefined;
  };
  const isBackdrop = (target: EventTarget | null) =>
    classicLobby &&
    !covered &&
    !document.hidden &&
    !reduced.matches &&
    target instanceof Element &&
    !target.closest(
      ".quiz-lobby-panel, .quiz-entry-heading, .quiz-entry-footer, .quiz-lobby-toolbar, button, a, input, select, textarea, [role=dialog], [role=alertdialog], [role=menu], [contenteditable=true]",
    );
  const track = (event: PointerEvent) => {
    if (pressed && Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y) > 10) {
      pressed = undefined;
    }
    if (reduced.matches || !finePointer.matches || covered || event.pointerType !== "mouse") return;
    targetX = Math.max(-1, Math.min(1, (event.clientX * 2) / width - 1));
    targetY = Math.max(-1, Math.min(1, (event.clientY * 2) / height - 1));
    if (classicLobby) {
      classicFlow.steer(
        isBackdrop(event.target) ? { x: (targetX + 1) / 2, y: (targetY + 1) / 2 } : undefined,
      );
    }
  };
  const press = (event: PointerEvent) => {
    pressed =
      event.isPrimary && event.button === 0 && isBackdrop(event.target)
        ? { x: event.clientX, y: event.clientY }
        : undefined;
  };
  const plant = (event: MouseEvent) => {
    const origin = pressed;
    pressed = undefined;
    if (
      !origin ||
      event.detail === 0 ||
      event.defaultPrevented ||
      !isBackdrop(event.target) ||
      Math.hypot(event.clientX - origin.x, event.clientY - origin.y) > 10
    )
      return;
    classicFlow.plant(
      { x: event.clientX, y: event.clientY },
      elapsed,
      width,
      height,
      classicLobby?.querySelector(".quiz-lobby-panel")?.getBoundingClientRect(),
    );
  };
  const updateDepth = (dt: number) => {
    if (!finePointer.matches || reduced.matches) {
      center();
      classicFlow.steer();
    }
    const ease = reduced.matches || !finePointer.matches ? 1 : 1 - Math.exp(-dt * 6);
    const nextX = depthX + (targetX - depthX) * ease;
    const nextY = depthY + (targetY - depthY) * ease;
    if (nextX === depthX && nextY === depthY) return;
    depthX = Math.abs(targetX - nextX) < 0.001 ? targetX : nextX;
    depthY = Math.abs(targetY - nextY) < 0.001 ? targetY : nextY;
    if (aurora) aurora.style.transform = `translate3d(${depthX * 5}px,${depthY * 4}px,0)`;
  };
  // Tiny offscreen sprites cache the soft kernels; no per-frame gradients/blur.
  const sprites = new Map<string, HTMLCanvasElement>();
  for (const tint of new Set(particles.map((p) => p.tint))) {
    const sprite = document.createElement("canvas");
    sprite.width = sprite.height = 32;
    const c = sprite.getContext("2d");
    if (!c) continue;
    const glow = c.createRadialGradient(16, 16, 0, 16, 16, 16);
    glow.addColorStop(0, `rgba(${tint},1)`);
    glow.addColorStop(0.14, `rgba(${tint},.95)`);
    glow.addColorStop(0.32, `rgba(${tint},.28)`);
    glow.addColorStop(0.62, `rgba(${tint},.06)`);
    glow.addColorStop(1, `rgba(${tint},0)`);
    c.fillStyle = glow;
    c.fillRect(0, 0, 32, 32);
    sprites.set(tint, sprite);
  }
  // A restrained four-ray highlight cached once, visible only at a peak.
  const glint = document.createElement("canvas");
  glint.width = glint.height = 64;
  const g = glint.getContext("2d");
  if (g) {
    const ray = g.createLinearGradient(0, 0, 64, 0);
    ray.addColorStop(0, "rgba(213,224,255,0)");
    ray.addColorStop(0.5, "rgba(242,240,255,.8)");
    ray.addColorStop(1, "rgba(213,224,255,0)");
    g.fillStyle = ray;
    g.fillRect(0, 30.5, 64, 3);
    g.translate(32, 32);
    g.rotate(Math.PI / 2);
    g.translate(-32, -32);
    g.fillRect(6, 31, 52, 2);
  }
  const draw = () => {
    paintAurora?.(elapsed, width, height, classicLobby ? classicFlow.influence : undefined);
    ctx.clearRect(0, 0, width, height);
    const special = Math.max(1, Math.round(count * 0.05));
    const soft = Math.round(count * 0.25);
    for (let i = 0; i < count; i++) {
      const p = particles[i],
        s = particleSample(p, elapsed);
      const highlight = i < special,
        softCore = i < special + soft;
      const sparkle = reduced.matches ? 0 : s.sparkle;
      // Brighter stars fade to zero before the next event changes location.
      const relocating = softCore && !reduced.matches;
      const x = (relocating ? s.x : p.x) * width + depthX * 2;
      const y = (relocating ? s.y : p.y) * height + depthY * 1.5;
      ctx.globalAlpha = relocating ? sparkle : softCore ? 0.65 : 0.28 + sparkle * 0.55;
      const sprite = sprites.get(p.tint);
      const size = (highlight ? 11 : softCore ? 8 : 4.2) * (p.radius / 0.65);
      if (sprite) ctx.drawImage(sprite, x - size / 2, y - size / 2, size, size);
      if (highlight && sparkle > 0) {
        ctx.globalAlpha = sparkle ** 3 * 0.65;
        ctx.drawImage(glint, x - 7, y - 7, 14, 14);
      }
    }
    ctx.globalAlpha = 1;
    if (!reduced.matches) {
      skyEvents(ctx, elapsed, width, height);
      if (classicLobby)
        classicFlow.draw(ctx, elapsed, width, height, depthX, depthY, sprites.get("220,210,255"));
    }
  };
  const stop = () => {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    last = null;
  };
  const tick = (now: number) => {
    frame = 0;
    if (disposed || document.hidden || covered || reduced.matches) {
      last = null;
      return;
    }
    // Cap exceptionally delayed frames, avoiding a visible leap after a stall.
    const dt = last === null ? 0 : Math.min(Math.max(0, now - last), 50) / 1000;
    elapsed += dt;
    updateDepth(dt);
    if (classicLobby) classicFlow.advance(elapsed, dt);
    last = now;
    draw();
    frame = requestAnimationFrame(tick);
  };
  const sync = () => {
    stop();
    if (reduced.matches) classicFlow.clear();
    if (disposed || document.hidden || covered) return;
    updateDepth(0);
    draw();
    if (!reduced.matches) frame = requestAnimationFrame(tick);
  };
  const resize = () => {
    width = Math.max(1, window.innerWidth);
    height = Math.max(1, window.innerHeight);
    count = particleBudget(width, height, navigator.hardwareConcurrency || 8);
    const dpr = canvasDpr(width, height, window.devicePixelRatio || 1);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    sync();
  };
  const syncContext = () => {
    const lobby = document.querySelector<HTMLElement>("[data-classic-ambient]");
    if (lobby !== classicLobby) {
      classicLobby = lobby;
      classicFlow.clear();
      pressed = undefined;
    }
    const next = !!document.querySelector('[role="dialog"][data-state="open"]');
    if (next !== covered) {
      covered = next;
      if (covered) resetPointer();
      sync();
    }
  };
  const observer = new MutationObserver(syncContext);
  observer.observe(document.body, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ["data-state", "data-classic-ambient"],
  });
  syncContext();
  window.addEventListener("pointermove", track, { passive: true });
  document.addEventListener("pointerdown", press, { capture: true, passive: true });
  document.addEventListener("click", plant);
  document.addEventListener("pointerleave", releaseDepth);
  document.addEventListener("pointercancel", resetPointer);
  window.addEventListener("blur", resetPointer);
  window.addEventListener("resize", resize);
  document.addEventListener("visibilitychange", sync);
  reduced.addEventListener("change", sync);
  resize();
  return () => {
    disposed = true;
    stop();
    observer.disconnect();
    window.removeEventListener("pointermove", track);
    document.removeEventListener("pointerdown", press, true);
    document.removeEventListener("click", plant);
    document.removeEventListener("pointerleave", releaseDepth);
    document.removeEventListener("pointercancel", resetPointer);
    window.removeEventListener("blur", resetPointer);
    window.removeEventListener("resize", resize);
    document.removeEventListener("visibilitychange", sync);
    reduced.removeEventListener("change", sync);
    sprites.clear();
    ctx.clearRect(0, 0, width, height);
  };
}
