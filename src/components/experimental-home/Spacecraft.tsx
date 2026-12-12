import { useEffect, useRef, useState } from "react";
import { ShipCockpit } from "./ShipCockpit";
import { ShipEngines } from "./ShipEngines";
import { ShipHull } from "./ShipHull";
import { ShipExhaust } from "./ShipParticles";
import "./space-home.css";

export const spaceDepartureMs = 750;

const pilotActionMs = 1350;
const pilotIdleMs = 20_000;
const reducedMotion = "(prefers-reduced-motion: reduce)";
type PilotAction = "look" | "yawn" | "wave";

function Cockpit() {
  const [pilotAction, setPilotAction] = useState<PilotAction | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const lobby = buttonRef.current?.closest(".space-home");
    if (!lobby) return;

    const motion = window.matchMedia(reducedMotion);
    let lastActivity = performance.now();
    let timer: number;
    const trackActivity = () => {
      lastActivity = performance.now();
    };
    const reactIfIdle = () => {
      const remaining = pilotIdleMs - (performance.now() - lastActivity);
      if (remaining > 0) {
        timer = window.setTimeout(reactIfIdle, remaining);
        return;
      }

      if (!motion.matches && !document.hidden && buttonRef.current?.getClientRects().length) {
        const action = Math.random() < 0.7 ? "look" : "yawn";
        setPilotAction((current) => (current === "wave" ? current : action));
      }
      timer = window.setTimeout(reactIfIdle, pilotIdleMs + Math.random() * 15_000);
    };

    for (const event of ["pointermove", "pointerdown", "keydown", "focusin"]) {
      lobby.addEventListener(event, trackActivity);
    }
    timer = window.setTimeout(reactIfIdle, pilotIdleMs + Math.random() * 6000);
    return () => {
      for (const event of ["pointermove", "pointerdown", "keydown", "focusin"]) {
        lobby.removeEventListener(event, trackActivity);
      }
      window.clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    if (!pilotAction) return;
    const timer = window.setTimeout(() => setPilotAction(null), pilotActionMs);
    return () => window.clearTimeout(timer);
  }, [pilotAction]);

  return (
    <div className="space-home-cockpit" data-pilot-action={pilotAction ?? undefined}>
      <ShipCockpit />
      <button
        ref={buttonRef}
        type="button"
        className="space-home-pilot-button"
        aria-label="Astronauten begrüßen"
        onClick={() => setPilotAction("wave")}
      />
    </div>
  );
}

export function Spacecraft({ quiz }: { quiz?: number }) {
  const pulseRef = useRef<HTMLDivElement>(null);
  const previousQuiz = useRef(quiz);

  useEffect(() => {
    const previous = previousQuiz.current;
    previousQuiz.current = quiz;
    if (previous === quiz || window.matchMedia(reducedMotion).matches) return;

    const animation = pulseRef.current?.animate(
      [
        { opacity: 0, backgroundPosition: "110% 0" },
        { opacity: 0.75, offset: 0.36 },
        { opacity: 0, backgroundPosition: "-10% 0" },
      ],
      { duration: 720, easing: "ease-out" },
    );
    return () => animation?.cancel();
  }, [quiz]);

  return (
    <div className="space-home-craft">
      <div className="space-home-engines" aria-hidden="true">
        <ShipExhaust />
        <ShipEngines />
      </div>
      <Cockpit />
      <div className="space-home-hull" aria-hidden="true">
        <ShipHull />
      </div>
      <div ref={pulseRef} className="space-home-pulse" aria-hidden="true" />
    </div>
  );
}
