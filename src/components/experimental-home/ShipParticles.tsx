import type { CSSProperties } from "react";
import "./ship-motion.css";

type ParticleStyle = CSSProperties & Record<`--${string}`, string | number>;

const stars = [
  { x: 8, y: 17, size: 1.4, duration: 22, delay: -3 },
  { x: 13, y: 74, size: 1.1, duration: 27, delay: -4 },
  { x: 24, y: 35, size: 1.3, duration: 28, delay: -6 },
  { x: 28, y: 10, size: 1, duration: 23, delay: -8 },
  { x: 36, y: 68, size: 1.7, duration: 20, delay: -9 },
  { x: 43, y: 92, size: 1.1, duration: 27, delay: -11 },
  { x: 47, y: 22, size: 1.6, duration: 21, delay: -12 },
  { x: 56, y: 81, size: 1.2, duration: 25, delay: -17 },
  { x: 61, y: 6, size: 1.1, duration: 26, delay: -3 },
  { x: 66, y: 43, size: 1.4, duration: 22, delay: -15 },
  { x: 74, y: 91, size: 1.8, duration: 20, delay: -17 },
  { x: 79, y: 16, size: 1.2, duration: 28, delay: -14 },
  { x: 84, y: 60, size: 1, duration: 25, delay: -14 },
  { x: 91, y: 37, size: 1.7, duration: 21, delay: -6 },
  { x: 96, y: 76, size: 1.2, duration: 24, delay: -14 },
  { x: 103, y: 25, size: 1.7, duration: 20, delay: -10 },
  { x: 114, y: 51, size: 1.3, duration: 24, delay: -20 },
  { x: 120, y: 86, size: 1.6, duration: 21, delay: -15 },
];

const sparks = [
  { y: -3, drift: -9, distance: -57, size: 2, duration: 1.4, delay: -0.5 },
  { y: 2, drift: 6, distance: -77, size: 1.5, duration: 1.65, delay: -1.1 },
  { y: 0, drift: -2, distance: -91, size: 2, duration: 1.5, delay: -0.9 },
  { y: 4, drift: 8, distance: -64, size: 1.5, duration: 1.35, delay: -0.25 },
  { y: -6, drift: -6, distance: -46, size: 1, duration: 1.16, delay: -0.64 },
  { y: 1, drift: 2, distance: -86, size: 1.7, duration: 1.6, delay: -0.05 },
  { y: 6, drift: 5, distance: -51, size: 1.2, duration: 1.18, delay: -0.11 },
  { y: -1, drift: -4, distance: -73, size: 1.4, duration: 1.52, delay: -1.33 },
];

export function ShipStarfield() {
  return (
    <div className="space-starfield" aria-hidden="true">
      <div className="space-starfield__drift">
        {stars.map(({ x, y, size, duration, delay }) => (
          <span
            key={x}
            className="space-starfield__star"
            style={
              {
                left: `${x}%`,
                top: `${y}%`,
                "--star-size": `${size}px`,
                animationDuration: `${duration}s`,
                animationDelay: `${delay}s`,
              } as ParticleStyle
            }
          />
        ))}
      </div>
    </div>
  );
}

export function ShipExhaust() {
  return (
    <div className="space-exhaust" aria-hidden="true">
      {["upper", "lower"].map((nozzle, index) => (
        <div className="space-exhaust__nozzle" data-nozzle={nozzle} key={nozzle}>
          <div className="space-exhaust__plume">
            {sparks.map(({ y, drift, distance, size, duration, delay }) => (
              <span
                key={distance}
                className="space-exhaust__spark"
                style={
                  {
                    "--spark-y": `${y}px`,
                    "--spark-drift": `${drift}px`,
                    "--spark-distance": `${distance}px`,
                    "--spark-size": `${size}px`,
                    animationDuration: `${duration}s`,
                    animationDelay: `${delay - index * 0.21}s`,
                  } as ParticleStyle
                }
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
