import { useId } from "react";

// Each fold uses matching cubic segments so its entire outline can interpolate.
const folds = [
  {
    name: "veil",
    duration: 14.6,
    phase: 3,
    poses: [
      "M -26 40 C 8 50 9 2 44 12 C 72 20 83 11 110 -16 L 114 23 C 83 53 73 49 43 40 C 16 32 7 78 -26 70 Z",
      "M -26 0 C 4 -14 15 31 43 35 C 73 39 85 10 110 17 L 114 47 C 81 39 78 67 44 64 C 18 61 5 21 -26 32 Z",
      "M -26 62 C 6 69 18 25 43 11 C 68 -5 92 25 110 20 L 114 54 C 86 55 68 27 44 43 C 18 55 6 99 -26 92 Z",
      "M -26 38 C 6 47 16 0 42 -5 C 71 -12 88 34 110 29 L 114 57 C 86 62 70 21 43 25 C 16 30 6 75 -26 70 Z",
    ],
  },
  {
    name: "silk",
    duration: 11.8,
    phase: 4.9,
    poses: [
      "M -24 84 C 10 92 14 68 42 57 C 64 48 71 29 110 33 L 114 62 C 79 54 73 71 45 80 C 16 90 8 111 -24 109 Z",
      "M -24 65 C 4 81 16 71 40 43 C 63 18 86 41 110 49 L 114 75 C 80 67 70 52 44 70 C 14 95 5 103 -24 90 Z",
      "M -24 77 C 5 64 16 41 43 37 C 76 33 82 60 110 54 L 114 82 C 83 85 72 58 45 63 C 11 67 4 90 -24 103 Z",
      "M -24 56 C 3 42 20 57 42 65 C 74 75 82 28 110 12 L 114 37 C 84 54 79 91 46 90 C 20 87 5 65 -24 82 Z",
    ],
  },
  {
    name: "sheen",
    duration: 16.3,
    phase: 7.8,
    poses: [
      "M -24 48 C 5 68 21 46 41 40 C 62 34 80 46 109 10 L 112 27 C 84 60 61 47 44 53 C 20 60 8 83 -24 67 Z",
      "M -24 62 C 8 63 20 31 42 26 C 72 19 84 29 109 47 L 112 65 C 88 47 75 34 45 42 C 20 50 9 79 -24 80 Z",
      "M -24 72 C 6 79 13 51 41 47 C 72 42 81 66 109 52 L 112 70 C 81 89 76 59 44 62 C 14 65 8 97 -24 91 Z",
      "M -24 41 C 4 17 16 47 42 52 C 67 57 83 16 109 12 L 112 30 C 83 35 71 77 44 68 C 15 62 7 35 -24 59 Z",
    ],
  },
] as const;

export function PlayerColorArt({ index, animated }: { index: number; animated: boolean }) {
  const id = useId();

  return (
    <svg
      className="candidate-color-art"
      viewBox="0 0 84 80"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <radialGradient id={`${id}-base`} cx="87%" cy="14%" r="94%">
          <stop stopColor="var(--silk-shadow)" />
          <stop offset="100%" stopColor="var(--silk-deep)" />
        </radialGradient>
        <linearGradient id={`${id}-veil`} x1="25%" y1="0%" x2="68%" y2="100%">
          <stop stopColor="var(--silk-deep)" stopOpacity=".15" />
          <stop offset="37%" stopColor="var(--silk-medium)" stopOpacity=".92" />
          <stop offset="51%" stopColor="var(--silk-light)" stopOpacity=".85" />
          <stop offset="78%" stopColor="var(--silk-shadow)" stopOpacity=".88" />
          <stop offset="100%" stopColor="var(--silk-deep)" stopOpacity=".28" />
        </linearGradient>
        <linearGradient id={`${id}-silk`} x1="27%" y1="0%" x2="65%" y2="100%">
          <stop stopColor="var(--silk-shadow)" stopOpacity=".56" />
          <stop offset="32%" stopColor="var(--silk-medium)" stopOpacity=".88" />
          <stop offset="47%" stopColor="var(--silk-light)" />
          <stop offset="60%" stopColor="var(--silk-medium)" />
          <stop offset="90%" stopColor="var(--silk-shadow)" />
          <stop offset="100%" stopColor="var(--silk-deep)" />
        </linearGradient>
        <linearGradient id={`${id}-sheen`} x1="40%" y1="0%" x2="60%" y2="100%">
          <stop stopColor="var(--silk-medium)" stopOpacity="0" />
          <stop offset="49%" stopColor="var(--silk-light)" stopOpacity=".56" />
          <stop offset="65%" stopColor="var(--silk-medium)" stopOpacity=".46" />
          <stop offset="100%" stopColor="var(--silk-shadow)" stopOpacity="0" />
        </linearGradient>
        <filter id={`${id}-soften`} x="0" y="0" width="84" height="80" filterUnits="userSpaceOnUse">
          <feGaussianBlur stdDeviation="1.8" />
        </filter>
      </defs>
      <rect width="84" height="80" fill={`url(#${id}-base)`} />
      {folds.map(({ name, duration, phase, poses }) => (
        <path
          key={name}
          d={poses[0]}
          fill={`url(#${id}-${name})`}
          filter={name === "veil" ? `url(#${id}-soften)` : undefined}
        >
          {animated && (
            <animate
              attributeName="d"
              values={[...poses, poses[0]].join(";")}
              begin={`-${(phase + index * 1.67).toFixed(2)}s`}
              dur={`${duration}s`}
              calcMode="spline"
              keyTimes="0;0.24;0.49;0.73;1"
              keySplines=".39 0 .61 1;.39 0 .61 1;.39 0 .61 1;.39 0 .61 1"
              repeatCount="indefinite"
            />
          )}
        </path>
      ))}
    </svg>
  );
}
