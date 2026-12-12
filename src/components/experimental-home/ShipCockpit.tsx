import { useId } from "react";

import { ShipPilot } from "./ShipPilot";

const noseOutline =
  "M0 43H32C99 43 139 58 177 81L229 113 261 137q8 6 8 12t-10 14l-32 19-67 28q-48 18-100 18H0Z";
const canopyOpening =
  "M46 133q7-28 33-44 25-15 58-12 28 2 56 24l23 22q6 5-2 9l-37 12q-23 7-53 8l-75-3q-6-1-3-16Z";

export function ShipCockpit() {
  const id = useId();
  const metal = `${id}-metal`;
  const rim = `${id}-rim`;
  const glass = `${id}-glass`;
  const glaze = `${id}-glaze`;
  const reflection = `${id}-reflection`;
  const window = `${id}-window`;

  return (
    <svg
      aria-hidden="true"
      focusable="false"
      className="space-ship__cockpit"
      viewBox="0 0 274 270"
      width="100%"
      height="100%"
    >
      <defs>
        <linearGradient id={metal} x1="0" y1="0" x2=".2" y2="1" gradientUnits="objectBoundingBox">
          <stop stopColor="#514d70" />
          <stop offset=".25" stopColor="#3a385a" />
          <stop offset=".56" stopColor="#292b48" />
          <stop offset=".79" stopColor="#23243c" />
          <stop offset="1" stopColor="#181a2e" />
        </linearGradient>
        <linearGradient id={rim} x1="0" y1="0" x2=".25" y2="1" gradientUnits="objectBoundingBox">
          <stop stopColor="#8384a8" />
          <stop offset=".4" stopColor="#565c7e" />
          <stop offset=".68" stopColor="#353951" />
          <stop offset="1" stopColor="#191c31" />
        </linearGradient>
        <linearGradient id={glass} x1="0" y1="0" x2=".65" y2="1" gradientUnits="objectBoundingBox">
          <stop stopColor="#526f93" />
          <stop offset=".48" stopColor="#283d60" />
          <stop offset="1" stopColor="#161f36" />
        </linearGradient>
        <linearGradient id={glaze} x1=".2" y1="0" x2=".38" y2="1" gradientUnits="objectBoundingBox">
          <stop stopColor="#bbddf0" stopOpacity=".33" />
          <stop offset=".48" stopColor="#7a9ac5" stopOpacity=".07" />
          <stop offset="1" stopColor="#203354" stopOpacity=".32" />
        </linearGradient>
        <linearGradient
          id={reflection}
          x1="0"
          y1="0"
          x2="1"
          y2=".3"
          gradientUnits="objectBoundingBox"
        >
          <stop stopColor="#c5ddfa" stopOpacity="0" />
          <stop offset=".55" stopColor="#c6e2fc" stopOpacity=".53" />
          <stop offset="1" stopColor="#c8e5fc" stopOpacity="0" />
        </linearGradient>
        <clipPath id={window}>
          <path d={canopyOpening} />
        </clipPath>
      </defs>
      <path d={noseOutline} fill={`url(#${metal})`} stroke="#5d5b7d" strokeWidth="1.35" />
      <path
        d="M0 49h32q83 0 143 37l52 32 29 21-30-14-57-30Q110 61 39 64H0Z"
        fill="#a49cc2"
        fillOpacity=".2"
      />
      <path
        d="M0 160h49l56 11 82-2 71-15 6-4q0 7-8 11l-30 17-66 28q-48 18-99 18H0Z"
        fill="#15182e"
        fillOpacity=".73"
      />
      <path
        d="M0 184h53l48 7q33 2 73-3l62-16-12 8-65 27q-46 17-102 16H0Z"
        fill="#5d577e"
        fillOpacity=".19"
      />
      <path
        d="M0 54h33q80-1 137 33m56 35 33 23M0 221h53q61 0 104-17l50-21"
        fill="none"
        stroke="#9b96bc"
        strokeOpacity=".34"
        strokeWidth="1.1"
      />
      <path
        d="M0 78h34l16 14m-50 91h37l15 33m17-35 15 24 30 3m82-40 20 9"
        fill="none"
        stroke="#111429"
        strokeOpacity=".72"
        strokeWidth="1.35"
      />
      <path d="M0 88h26l14 12-9 45-11 12H0Z" fill="#30324d" stroke="#615f80" strokeOpacity=".55" />
      <path
        d="M9 102h16m-18 7h15m-17 7h15"
        fill="none"
        stroke="#918bb1"
        strokeOpacity=".45"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <path
        d="M39 135q5-34 34-51 26-16 65-13 31 3 59 26l25 23q11 10-4 18l-37 12q-26 8-56 9l-76-3q-13-1-10-21Z"
        fill={`url(#${rim})`}
        stroke="#6e7193"
        strokeWidth="1.1"
      />
      <path d={canopyOpening} fill={`url(#${glass})`} stroke="#14192f" strokeWidth="1.55" />
      <g clipPath={`url(#${window})`}>
        <path
          d="M48 143q14-35 45-53 25-12 54-7l15 5q-37-4-69 17t-30 39Z"
          fill="#83a8cb"
          fillOpacity=".19"
        />
        <path d="M54 146q15-24 36-32 13-6 25-5l-20 44Z" fill="#1f2944" fillOpacity=".72" />
        <ShipPilot />
        <path
          d="M39 143q60 3 118 1l14-10q14-9 35-6l17 4v25H39Z"
          fill="#222c49"
          stroke="#60779f"
          strokeWidth="1.2"
        />
        <path
          d="m169 139 9-4h13m4-1h5"
          fill="none"
          stroke="#9ed1e4"
          strokeOpacity=".85"
          strokeWidth="1.15"
          strokeLinecap="round"
        />
        <path d={canopyOpening} fill={`url(#${glaze})`} />
        <path
          d="M54 120q27-29 70-35 20-2 41 8"
          fill="none"
          stroke="#b6cdeb"
          strokeOpacity=".33"
          strokeWidth="1.3"
          strokeLinecap="round"
        />
        <path
          className="space-ship__glass-sheen"
          d="M46 142q28-37 67-56l8-5h21q-47 25-70 66Zm94 10q15-25 46-47l13 11q-23 16-31 34Z"
          fill={`url(#${reflection})`}
        />
      </g>
      <path
        d="M47 148q34 3 75 4m68-12 23-8m-63-51 15 5"
        fill="none"
        stroke="#a7a5c5"
        strokeOpacity=".53"
        strokeWidth="1.15"
        strokeLinecap="round"
      />
      <path
        d="M153 75q20 25 25 70"
        fill="none"
        stroke="#333a58"
        strokeOpacity=".85"
        strokeWidth="4.7"
      />
      <path
        d="M155 77q17 24 21 66"
        fill="none"
        stroke="#a2a3c4"
        strokeOpacity=".48"
        strokeWidth="1.25"
      />
      <path d="M67 172h64l18-4-9 12-15 3H78Z" fill="#171b30" stroke="#5f607e" strokeOpacity=".72" />
      <path
        d="M78 176h36m3 0h19"
        stroke="#787697"
        strokeOpacity=".54"
        strokeWidth="1.25"
        strokeLinecap="round"
      />
      <path
        d="m225 151 25-6 10 3-6 5-26 8-10 1Z"
        fill="#3b3b58"
        stroke="#757291"
        strokeOpacity=".67"
      />
      <path
        className="space-ship__position-light"
        d="m230 154 18-4"
        fill="none"
        stroke="#d6b9b4"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <path
        d="M42 168h5m5 0h2"
        stroke="#8182a5"
        strokeOpacity=".74"
        strokeWidth="1.15"
        strokeLinecap="round"
      />
    </svg>
  );
}
