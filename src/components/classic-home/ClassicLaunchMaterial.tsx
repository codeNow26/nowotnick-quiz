import { useEffect, useId, useRef } from "react";
import "./classic-launch.css";

const width = 840;
const height = 68;
const samplePositions = [-65, 10, 85, 160, 235, 310, 385, 460, 535, 610, 685, 760, 835, 910];

type Point = [x: number, y: number];
type Surface = {
  x: number;
  y: number;
  engagement: number;
  compression: number;
};

const restingSurface: Surface = { x: 0.5, y: 0.5, engagement: 0, compression: 0 };
const clamp = (value: number) => Math.max(0, Math.min(1, value));
const rounded = (value: number) => Math.round(value * 10) / 10;

function curve(points: Point[]) {
  const [firstX, firstY] = points[0];
  return points.slice(1).reduce(
    (path, [x, y], index) => {
      const [leftX, leftY] = points[index];
      const [beforeX, beforeY] = points[index - 1] ?? points[index];
      const [afterX, afterY] = points[index + 2] ?? [x, y];
      return (
        path +
        ` C${rounded(leftX + (x - beforeX) / 6)} ${rounded(leftY + (y - beforeY) / 6)}` +
        ` ${rounded(x - (afterX - leftX) / 6)} ${rounded(y - (afterY - leftY) / 6)}` +
        ` ${rounded(x)} ${rounded(y)}`
      );
    },
    `M${rounded(firstX)} ${rounded(firstY)}`,
  );
}

function materialPaths(surface: Surface, release: number) {
  const upper: Point[] = [];
  const underside: Point[] = [];
  const back: Point[] = [];
  const backUnderside: Point[] = [];

  for (const x of samplePositions) {
    const distance = (x - surface.x * width) / 122;
    const bend = Math.exp(-(distance ** 2));
    const shoulder = Math.exp(-((Math.abs(distance) - 0.45 - release * 1.2) ** 2) * 3);
    const compression = surface.compression * bend;
    const opening = Math.sin(release * Math.PI) * shoulder;

    // The top and underside deform at different rates, so the fold visibly
    // compresses under the pointer and opens outward after activation.
    const rise =
      24 +
      8.5 * Math.sin(x / 88 + 0.9) +
      5.5 * Math.sin(x / 152 - 1.2) +
      surface.engagement * bend * ((surface.y - 0.5) * 22 - 11 + distance * 10) +
      compression * 14 -
      opening * 12;
    const depth =
      23 + 5 * Math.sin(x / 94 - 1.3) + surface.engagement * bend * 7 - compression * 11;
    const backRise = 44 + 12 * Math.sin(x / 109 + 1.8) - bend * surface.engagement * 7;

    upper.push([x, rise]);
    underside.push([x, rise + depth]);
    back.push([x, backRise]);
    backUnderside.push([x, backRise + 22 + opening * 7]);
  }

  const edge = curve(upper);
  return {
    back: `${curve(back)} ${curve(backUnderside.reverse()).replace(/^M/, "L")} Z`,
    front: `${edge} ${curve(underside.reverse()).replace(/^M/, "L")} Z`,
    edge,
  };
}

const restingPaths = materialPaths(restingSurface, 0);

export function ClassicLaunchMaterial() {
  const id = useId();
  const materialRef = useRef<HTMLSpanElement>(null);
  const backRef = useRef<SVGPathElement>(null);
  const frontRef = useRef<SVGPathElement>(null);
  const edgeRef = useRef<SVGPathElement>(null);

  useEffect(() => {
    const material = materialRef.current;
    const button = material?.closest("button");
    if (!button) return;

    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const listeners = new AbortController();
    const options = { signal: listeners.signal };
    const target = { ...restingSurface };
    const surface = { ...restingSurface };
    const channels = ["x", "y", "engagement", "compression"] as const;
    let frame = 0;
    let lastFrame = 0;
    let releasedAt: number | null = null;
    let pointer: { x: number; y: number } | null = null;

    const paint = (current: Surface, release: number) => {
      const paths = materialPaths(current, release);
      backRef.current?.setAttribute("d", paths.back);
      frontRef.current?.setAttribute("d", paths.front);
      edgeRef.current?.setAttribute("d", paths.edge);
    };

    const animate = (now: number) => {
      frame = 0;
      if (pointer) {
        const bounds = button.getBoundingClientRect();
        if (bounds.width && bounds.height) {
          target.x = clamp((pointer.x - bounds.left) / bounds.width);
          target.y = clamp((pointer.y - bounds.top) / bounds.height);
        }
        pointer = null;
      }

      const elapsed = Math.max(0, Math.min(now - lastFrame, 32));
      lastFrame = now;
      let settling = false;
      for (const channel of channels) {
        const distance = target[channel] - surface[channel];
        const timeConstant = channel === "compression" ? 33 : 106;
        if (Math.abs(distance) < 0.002) {
          surface[channel] = target[channel];
        } else {
          surface[channel] += distance * (1 - Math.exp(-elapsed / timeConstant));
          settling = true;
        }
      }

      const release = releasedAt === null ? 0 : clamp((now - releasedAt) / 210);
      if (release === 1) releasedAt = null;
      paint(surface, release);
      if (settling || releasedAt !== null) frame = requestAnimationFrame(animate);
    };

    const schedule = () => {
      if (motion.matches || frame) return;
      lastFrame = performance.now();
      frame = requestAnimationFrame(animate);
    };

    const aim = (event: PointerEvent) => {
      if (motion.matches) return;
      pointer = { x: event.clientX, y: event.clientY };
      target.engagement = 1;
      schedule();
    };
    const aimOnHover = (event: PointerEvent) => {
      if (event.pointerType !== "touch") aim(event);
    };
    const relax = () => {
      pointer = null;
      target.engagement = button.matches(":focus-visible") ? 0.68 : 0;
      target.compression = 0;
      schedule();
    };
    const press = (event: PointerEvent) => {
      if (motion.matches || event.button !== 0 || !event.isPrimary) return;
      aim(event);
      target.compression = 1;
    };
    const release = () => {
      target.compression = 0;
      schedule();
    };
    const focus = () => {
      if (motion.matches || !button.matches(":focus-visible")) return;
      Object.assign(target, restingSurface, { engagement: 0.68 });
      schedule();
    };
    const keyPress = (event: KeyboardEvent) => {
      if (motion.matches || event.repeat || (event.key !== " " && event.key !== "Enter")) return;
      Object.assign(target, restingSurface, { engagement: 0.68, compression: 1 });
      schedule();
    };
    const keyRelease = (event: KeyboardEvent) => {
      if (event.key === " " || event.key === "Enter") release();
    };
    const activate = (event: MouseEvent) => {
      if (motion.matches) return;
      if (event.detail === 0) Object.assign(target, restingSurface, { engagement: 0.8 });
      target.compression = 0;
      releasedAt = performance.now();
      schedule();
    };
    const onMotionChange = () => {
      if (!motion.matches) return;
      cancelAnimationFrame(frame);
      frame = 0;
      releasedAt = null;
      pointer = null;
      Object.assign(target, restingSurface);
      Object.assign(surface, restingSurface);
      paint(surface, 0);
    };

    button.addEventListener("pointerenter", aimOnHover, options);
    button.addEventListener("pointermove", aimOnHover, { ...options, passive: true });
    button.addEventListener("pointerleave", relax, options);
    button.addEventListener("pointerdown", press, options);
    button.addEventListener("pointerup", release, options);
    button.addEventListener("pointercancel", relax, options);
    button.addEventListener("focus", focus, options);
    button.addEventListener("blur", relax, options);
    button.addEventListener("keydown", keyPress, options);
    button.addEventListener("keyup", keyRelease, options);
    button.addEventListener("click", activate, options);
    motion.addEventListener("change", onMotionChange, options);

    return () => {
      cancelAnimationFrame(frame);
      listeners.abort();
    };
  }, []);

  return (
    <span ref={materialRef} className="classic-launch-material" aria-hidden="true">
      <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" focusable="false">
        <defs>
          <linearGradient id={`${id}-depth`} x1="0%" y1="95%" x2="91%" y2="4%">
            <stop stopColor="#4030b1" stopOpacity=".78" />
            <stop offset=".42" stopColor="#4a38c1" stopOpacity=".42" />
            <stop offset=".76" stopColor="#6252db" stopOpacity=".16" />
            <stop offset="1" stopColor="#8675ef" stopOpacity=".34" />
          </linearGradient>
          <linearGradient id={`${id}-back`} x1="13%" y1="8%" x2="71%" y2="100%">
            <stop stopColor="#aca0ff" stopOpacity=".03" />
            <stop offset=".34" stopColor="#a99bff" stopOpacity=".33" />
            <stop offset=".59" stopColor="#7060e9" stopOpacity=".24" />
            <stop offset=".9" stopColor="#4030b1" stopOpacity=".48" />
            <stop offset="1" stopColor="#3d2c9f" stopOpacity=".18" />
          </linearGradient>
          <linearGradient id={`${id}-front`} x1="0%" y1="15%" x2="15%" y2="99%">
            <stop stopColor="#b5acff" stopOpacity=".34" />
            <stop offset=".36" stopColor="#8074ed" stopOpacity=".57" />
            <stop offset=".72" stopColor="#5845cb" stopOpacity=".54" />
            <stop offset="1" stopColor="#4838b2" stopOpacity="0" />
          </linearGradient>
          <linearGradient id={`${id}-edge`} x1="0%" y1="0%" x2="100%" y2="90%">
            <stop stopColor="#a79afa" stopOpacity=".18" />
            <stop offset=".22" stopColor="#d2c6ff" stopOpacity=".51" />
            <stop offset=".51" stopColor="#a79afa" stopOpacity=".31" />
            <stop offset=".82" stopColor="#c8c0ff" stopOpacity=".56" />
            <stop offset="1" stopColor="#a798f6" stopOpacity=".17" />
          </linearGradient>
          <linearGradient id={`${id}-shade`} x2="0%" y2="100%">
            <stop stopColor="#e0d6ff" stopOpacity=".09" />
            <stop offset=".25" stopColor="#e0d6ff" stopOpacity="0" />
            <stop offset=".72" stopColor="#2b1d87" stopOpacity="0" />
            <stop offset="1" stopColor="#2b1d87" stopOpacity=".36" />
          </linearGradient>
        </defs>
        <rect width={width} height={height} fill={`url(#${id}-depth)`} />
        <path ref={backRef} d={restingPaths.back} fill={`url(#${id}-back)`} />
        <path ref={frontRef} d={restingPaths.front} fill={`url(#${id}-front)`} />
        <path
          ref={edgeRef}
          d={restingPaths.edge}
          fill="none"
          stroke={`url(#${id}-edge)`}
          strokeWidth="0.85"
        />
        <rect width={width} height={height} fill={`url(#${id}-shade)`} />
      </svg>
    </span>
  );
}
