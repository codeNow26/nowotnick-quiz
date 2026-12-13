type Point = { x: number; y: number };
type Star = Point & { born: number; fades: number; phase: number; parent?: Star };
export type AuroraInfluence = {
  pointer: Point & { strength: number };
  light: Point & { strength: number };
  animating: boolean;
};

const fadeSeconds = 3.2;
const maxStars = 18;
const ink = ["#eef0ff", "#d9d3f5", "#c5dcf4"];
const ease = (value: number) => {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
};
const blend = (from: number, to: number, mix: number) => from + (to - from) * mix;

function visibleConnection(from: Point, to: Point, overlay: DOMRect | undefined) {
  if (!overlay) return true;
  // Clip the segment against the panel with room for its curved ink stroke.
  let first = 0;
  let last = 1;
  for (const [start, end, lower, upper] of [
    [from.x, to.x, overlay.left - 4, overlay.right + 4],
    [from.y, to.y, overlay.top - 4, overlay.bottom + 4],
  ]) {
    const delta = end - start;
    if (delta === 0) {
      if (start < lower || start > upper) return true;
      continue;
    }
    const a = (lower - start) / delta;
    const b = (upper - start) / delta;
    first = Math.max(first, Math.min(a, b));
    last = Math.min(last, Math.max(a, b));
    if (first > last) return true;
  }
  return false;
}

export function createClassicAmbientFlow() {
  const stars: Star[] = [];
  const pointer = { x: 0.5, y: 0.5, strength: 0 };
  const light = { ...pointer };
  const pointerTarget = { ...pointer };
  const lightTarget = { ...light };
  const influence: AuroraInfluence = { pointer, light, animating: false };
  let sequence = 0;
  let activatedAt = -Infinity;

  function steer(target?: Point) {
    if (target) {
      if (pointer.strength === 0) Object.assign(pointer, target);
      Object.assign(pointerTarget, target);
    }
    pointerTarget.strength = target ? 1 : 0;
  }

  function plant(point: Point, time: number, width: number, height: number, overlay?: DOMRect) {
    if (stars.length >= maxStars || time - activatedAt < 0.09) return;
    const pixel = (star: Star) => ({ x: star.x * width, y: star.y * height });
    const radius = Math.max(170, Math.min(480, width * 0.38));
    let nearest = radius;
    let parent: Star | undefined;
    for (const star of stars) {
      const position = pixel(star);
      const distance = Math.hypot(position.x - point.x, position.y - point.y);
      if (distance < 15) return;
      if (
        distance >= nearest ||
        time >= star.fades ||
        !visibleConnection(position, point, overlay)
      ) {
        continue;
      }
      nearest = distance;
      parent = star;
    }
    if (stars.length >= maxStars - 4) {
      stars[stars.length - (maxStars - 4)].fades = Math.min(
        stars[stars.length - (maxStars - 4)].fades,
        time,
      );
    }
    const phase = ++sequence;
    const star = {
      x: point.x / width,
      y: point.y / height,
      born: time,
      fades: time + 7.4 + (phase % 4) * 0.45,
      phase,
      parent,
    };
    stars.push(star);
    if (light.strength === 0) Object.assign(light, { x: star.x, y: star.y });
    Object.assign(lightTarget, { x: star.x, y: star.y });
    activatedAt = time;
  }

  function advance(time: number, dt: number) {
    const settle = (current: typeof pointer, target: typeof pointer) => {
      const position = 1 - Math.exp(-dt * 4.3);
      const intensity = 1 - Math.exp(-dt * (target.strength > current.strength ? 5.2 : 2.7));
      current.x = blend(current.x, target.x, position);
      current.y = blend(current.y, target.y, position);
      current.strength = blend(current.strength, target.strength, intensity);
      if (!target.strength && current.strength < 0.002) current.strength = 0;
      return (
        Math.abs(current.strength - target.strength) > 0.015 ||
        (current.strength > 0 &&
          Math.abs(current.x - target.x) + Math.abs(current.y - target.y) > 0.003)
      );
    };
    lightTarget.strength = time - activatedAt < 0.65 ? 1 : 0;
    const pointerMoves = settle(pointer, pointerTarget);
    const lightMoves = settle(light, lightTarget);
    influence.animating = pointerMoves || lightMoves;
    for (let i = stars.length - 1; i >= 0; i--) {
      const star = stars[i];
      if (time >= star.fades + fadeSeconds) stars.splice(i, 1);
      else if (star.parent && time >= star.parent.fades + fadeSeconds) star.parent = undefined;
    }
  }

  function draw(
    ctx: CanvasRenderingContext2D,
    time: number,
    width: number,
    height: number,
    depthX: number,
    depthY: number,
    glow?: HTMLCanvasElement,
  ) {
    if (!stars.length) return;
    const nodes = stars.map((star) => ({
      x: star.x * width + depthX * 3.2 + Math.sin(time * 0.55 + star.phase) * 0.9,
      y: star.y * height + depthY * 2.4 + Math.cos(time * 0.45 + star.phase) * 0.65,
      opacity:
        ease((time - star.born) / 0.55) * ease((star.fades + fadeSeconds - time) / fadeSeconds),
    }));
    ctx.save();
    ctx.strokeStyle = "#b5b7df";
    ctx.lineWidth = 0.85;
    ctx.lineCap = "round";
    stars.forEach((star, i) => {
      if (!star.parent) return;
      const start = nodes[stars.indexOf(star.parent)];
      const end = nodes[i];
      if (!start) return;
      const reach = ease((time - star.born - 0.12) / 0.72);
      const bend = Math.min(8, Math.hypot(end.x - start.x, end.y - start.y) * 0.045);
      const control = {
        x: blend(start.x, end.x, 0.5),
        y: blend(start.y, end.y, 0.5) + bend * (star.phase % 2 ? 1 : -1),
      };
      // Draw the visible portion of the quadratic curve, keeping its curvature
      // as it grows from the previous star.
      const x = blend(start.x, control.x, reach);
      const y = blend(start.y, control.y, reach);
      ctx.globalAlpha = 0.39 * Math.min(start.opacity, end.opacity);
      ctx.beginPath();
      ctx.moveTo(start.x, start.y);
      ctx.quadraticCurveTo(
        x,
        y,
        blend(x, blend(control.x, end.x, reach), reach),
        blend(y, blend(control.y, end.y, reach), reach),
      );
      ctx.stroke();
    });
    nodes.forEach(({ x, y, opacity }, i) => {
      const phase = stars[i].phase;
      ctx.fillStyle = ink[phase % ink.length];
      if (glow) {
        const size = phase % 4 === 1 ? 13 : 10;
        ctx.globalAlpha = opacity * 0.39;
        ctx.drawImage(glow, x - size / 2, y - size / 2, size, size);
      }
      ctx.globalAlpha = opacity * (0.78 + 0.1 * Math.sin(time * 1.15 + phase));
      ctx.beginPath();
      ctx.arc(x, y, phase % 4 === 1 ? 1.65 : 1.25, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();
  }

  const clear = () => {
    stars.length = 0;
    activatedAt = -Infinity;
    influence.animating = false;
    pointer.strength = pointerTarget.strength = light.strength = lightTarget.strength = 0;
  };
  return { steer, plant, advance, draw, clear, influence };
}
