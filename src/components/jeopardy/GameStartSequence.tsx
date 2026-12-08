import { useLayoutEffect, useRef, type Dispatch, type SetStateAction, type RefObject } from "react";
import { gsap } from "gsap";

export type CandidateOrigin = { left: number; top: number; width: number; height: number };

export function useGameStartAnimation(
  entering: boolean,
  setEntering: Dispatch<SetStateAction<boolean>>,
  candidateOrigins: RefObject<CandidateOrigin[]>,
) {
  const stageRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!entering || !stage) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const finish = () => { candidateOrigins.current = []; setEntering(false); };
    if (motion.matches) {
      finish();
      return;
    }

    const players = Array.from(stage.querySelectorAll<HTMLElement>(".quiz-player-card"));
    const headers = Array.from(stage.querySelectorAll<HTMLElement>(".quiz-category-card"));
    const questions = Array.from(stage.querySelectorAll<HTMLElement>(".quiz-question-card"));
    const viewport = stage.querySelector(".quiz-board-viewport");
    if (!viewport || !headers.length || !questions.length) {
      finish();
      return;
    }

    document.documentElement.classList.add("quiz-launch-scroll-lock");
    // Schedule the reflection across the part of the header row that is on screen.
    const board = viewport.getBoundingClientRect();
    const phases = headers.map((header) => {
      const rect = header.getBoundingClientRect();
      return Math.max(
        0,
        Math.min(1, (rect.left + rect.width / 2 - board.left) / Math.max(board.width, 1)),
      );
    });
    const lastRow = Math.max(1, Math.ceil(questions.length / headers.length) - 1);
    const context = gsap.context(() => {
      const sequence = gsap.timeline({ onComplete: finish });
      // Reveal the board as one surface first. The rows settle a few pixels later.
      sequence
        .from(stage.querySelector("header"), { opacity: 0, y: 3, duration: 0.23 }, 0)
        .from(viewport, { opacity: 0, duration: 0.24, ease: "sine.out" }, 0)
        .from(headers, { y: 3, duration: 0.27, ease: "power2.out" }, 0.02)
        .from(
          questions,
          {
            opacity: 0.62,
            y: 5,
            duration: 0.33,
            ease: "power2.out",
            stagger: (i: number) =>
              (0.15 * Math.floor(i / headers.length)) / lastRow +
              0.022 * phases[i % headers.length],
          },
          0.045,
        );

      // Match the actual lobby card rectangles to the scoreboard by player index.
      // No DOM clones, shared global IDs or fixed viewport assumptions.
      players.forEach((player, index) => {
        const source = candidateOrigins.current[index];
        const target = player.getBoundingClientRect();
        const visible = source && source.width > 0 && source.height > 0 &&
          source.top >= 0 && source.top + source.height <= window.innerHeight &&
          target.width > 0 && target.height > 0;
        if (!visible) {
          sequence.from(player, { opacity: 0, y: 5, duration: 0.28, ease: "power2.out" }, index * 0.025);
          return;
        }
        const x = source.left + source.width / 2 - (target.left + target.width / 2);
        const y = source.top + source.height / 2 - (target.top + target.height / 2);
        sequence.set(player, { zIndex: 30 }, 0)
          .fromTo(player,
            { x, y, scaleX: source.width / target.width, scaleY: source.height / target.height, opacity: .8, transformOrigin: "50% 50%" },
            { x: 0, y: 0, scaleX: 1, scaleY: 1, opacity: 1, duration: .52, ease: "power3.inOut" },
            index * .035)
          .set(player, { clearProps: "zIndex" }, .52 + index * .035);
      });

      headers.forEach((header, i) => {
        const glint = header.querySelector(".quiz-launch-edge");
        if (!glint) return;
        const at = 0.07 + 0.27 * phases[i];
        sequence
          .fromTo(glint, { xPercent: -18 }, { xPercent: 20, duration: 0.4, ease: "sine.inOut" }, at)
          .to(glint, { opacity: 1, duration: 0.14, ease: "sine.inOut" }, at)
          .to(glint, { opacity: 0, duration: 0.26, ease: "sine.inOut" }, at + 0.14);
      });
    }, stage);

    const motionChanged = () => {
      if (motion.matches) finish();
    };
    motion.addEventListener("change", motionChanged);
    return () => {
      motion.removeEventListener("change", motionChanged);
      context.revert();
      document.documentElement.classList.remove("quiz-launch-scroll-lock");
    };
  }, [entering, setEntering, candidateOrigins]);

  return stageRef;
}
