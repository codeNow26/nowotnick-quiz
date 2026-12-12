import { useId } from "react";

export function ShipPilot() {
  const id = useId();
  const suit = `${id}-suit`;
  const lining = `${id}-lining`;
  const face = `${id}-face`;

  return (
    <g transform="translate(101 87) scale(.93)">
      <defs>
        <linearGradient id={suit} x1="0" y1="0" x2="1" y2="1" gradientUnits="objectBoundingBox">
          <stop stopColor="#f0eefa" />
          <stop offset=".48" stopColor="#c5c6e0" />
          <stop offset="1" stopColor="#6d739a" />
        </linearGradient>
        <linearGradient id={lining} x1="0" y1="0" x2="1" y2="1" gradientUnits="objectBoundingBox">
          <stop stopColor="#767caa" />
          <stop offset=".52" stopColor="#3b426b" />
          <stop offset="1" stopColor="#292f53" />
        </linearGradient>
        <linearGradient id={face} x1="0" y1="0" x2="1" y2=".8" gradientUnits="objectBoundingBox">
          <stop stopColor="#b58786" />
          <stop offset=".45" stopColor="#e5b3a5" />
          <stop offset="1" stopColor="#ffe0bd" />
        </linearGradient>
      </defs>
      {/* Seat and shoulder harness. */}
      <path d="M4 78 7 47q1-11 13-13h8l6 44Z" fill="#12192f" stroke="#626789" strokeWidth="1.3" />
      <path
        d="M10 73 13 48q2-7 11-8"
        fill="none"
        stroke="#8f88ae"
        strokeOpacity=".62"
        strokeWidth="1.2"
      />
      <path
        d="M10 77 13 60q3-12 17-14l11 1q8 2 15 13l7 17Z"
        fill={`url(#${suit})`}
        stroke="#3d456c"
        strokeWidth="1.35"
      />
      <path d="m15 54 7-5 11 28H23Zm24-7 6 3-2 27h-7Z" fill={`url(#${lining})`} />
      <path
        d="m24 54 6 17m18-15-2 15"
        fill="none"
        stroke="#939abc"
        strokeOpacity=".8"
        strokeWidth=".9"
      />
      <rect
        x="26"
        y="60"
        width="13"
        height="8"
        rx="2"
        fill="#343f64"
        stroke="#727a9e"
        strokeWidth=".7"
      />
      <circle cx="30" cy="64" r=".95" fill="#bee0eb" />
      <path d="M33 64h3" stroke="#aa99d0" strokeWidth=".85" strokeLinecap="round" />

      <g className="space-ship__pilot-arm" style={{ transformOrigin: "16% 22%" }}>
        <path
          d="M37 53q5-4 9 0l11 11 3 2-4 10-16-9q-7-5-3-14Z"
          fill={`url(#${suit})`}
          stroke="#47517c"
          strokeWidth="1.3"
        />
        <path d="m48 60 8 7-4 5-6-4" fill={`url(#${lining})`} />
        <path
          d="m55 66 5 1 4-2q2-1 3 1t-2 4l4 2q2 2 0 3l-5 3q-2 1-4-1l-6-4Z"
          fill="#c7cee6"
          stroke="#535f85"
          strokeWidth="1.1"
          strokeLinejoin="round"
        />
        <path
          d="m63 71 4 3m-6-1 3 3"
          fill="none"
          stroke="#7c88b1"
          strokeWidth=".8"
          strokeLinecap="round"
        />
      </g>

      <path d="M20 43h27v7q-13 9-27 0Z" fill={`url(#${lining})`} stroke="#8491b7" strokeWidth="1" />
      <path d="M23 51q10 4 21-1" fill="none" stroke="#bcc4e0" strokeOpacity=".65" strokeWidth="1" />
      <g className="space-ship__pilot-head">
        <path
          d="M11 27Q10 10 23 5q16-7 29 3 9 7 9 22-1 13-11 17-17 8-29-1Q11 39 11 27Z"
          fill={`url(#${suit})`}
          stroke="#555e87"
          strokeWidth="1.2"
        />
        <path
          d="M17 19Q20 9 31 7q12-2 21 5"
          fill="none"
          stroke="#fbf6fc"
          strokeOpacity=".74"
          strokeWidth="1.3"
          strokeLinecap="round"
        />
        <path d="M14 30q0 12 12 17 10 5 22 0" fill="none" stroke="#8f92b4" strokeWidth="1.4" />
        <path
          d="M26 26q0-12 11-14 17-4 23 12 5 15-9 19-17 6-24-6-2-4-1-11Z"
          fill="#273659"
          stroke="#bec3dd"
          strokeWidth="1.1"
        />
        <path d="M34 22q6-9 16-5 8 3 9 13 1 8-8 11-12 4-18-5-3-7 1-14Z" fill={`url(#${face})`} />
        <path d="M33 27q1-8 8-11 8-2 12 3-8-3-10 3-2 4-6 3l-3 5Z" fill="#604e68" />
        <path
          d="M42 25q2-2 5 0m4 0q1-2 3-1"
          fill="none"
          stroke="#865e69"
          strokeWidth=".9"
          strokeLinecap="round"
        />
        <g className="space-ship__pilot-eyes" fill="#403346">
          <ellipse cx="46.2" cy="28.3" rx="1" ry="1.2" />
          <ellipse cx="54.1" cy="27.9" rx=".82" ry="1.05" />
        </g>
        <path
          d="M51 28.5 53 33l-2 .4"
          fill="none"
          stroke="#a76c78"
          strokeWidth=".73"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          className="space-ship__pilot-mouth"
          d="M47 35.5q2.8 2.4 5.2-.5"
          fill="#ac7079"
          stroke="#7c525f"
          strokeWidth=".95"
          strokeLinecap="round"
        />
        <path
          d="M37 36q1 0 2-1"
          stroke="#d78585"
          strokeOpacity=".8"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
        <path
          d="M29 22q9-9 22-7"
          fill="none"
          stroke="#a5d6ef"
          strokeOpacity=".55"
          strokeWidth="1.2"
          strokeLinecap="round"
        />
        <path
          d="M29 27q-3 8 5 13"
          fill="none"
          stroke="#94b3d6"
          strokeOpacity=".52"
          strokeWidth="1.15"
          strokeLinecap="round"
        />
        <circle cx="18" cy="32" r="7" fill={`url(#${lining})`} stroke="#afaed1" strokeWidth=".9" />
        <circle cx="18" cy="32" r="3.8" fill="#777da5" stroke="#4b537c" strokeWidth=".85" />
        <path
          d="m17 31 2 2"
          stroke="#d0d5ed"
          strokeOpacity=".7"
          strokeWidth="1.05"
          strokeLinecap="round"
        />
      </g>
    </g>
  );
}
