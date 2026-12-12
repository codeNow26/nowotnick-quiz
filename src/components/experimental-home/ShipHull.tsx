import { useId } from "react";

const hullRim =
  "M36 5H964Q975 5 983 16L991 27Q995 32 995 42V458Q995 468 991 473L983 484Q975 495 964 495H36Q25 495 17 484L9 473Q5 468 5 458V42Q5 32 9 27L17 16Q25 5 36 5Z";
const panelOpening =
  "M54 19H946Q979 19 979 51V449Q979 481 946 481H54Q21 481 21 449V51Q21 19 54 19Z";

export function ShipHull() {
  const id = useId();
  const metal = `${id}-metal`;
  const edge = `${id}-edge`;

  return (
    <svg
      aria-hidden="true"
      focusable="false"
      className="space-ship__hull"
      viewBox="0 0 1000 500"
      preserveAspectRatio="none"
      width="100%"
      height="100%"
    >
      <defs>
        <linearGradient id={metal} x1="0" y1="0" x2="0" y2="1" gradientUnits="objectBoundingBox">
          <stop stopColor="#48435f" />
          <stop offset=".13" stopColor="#292643" />
          <stop offset=".6" stopColor="#1a1930" />
          <stop offset="1" stopColor="#29263e" />
        </linearGradient>
        <linearGradient id={edge} x1="0" y1="0" x2="1" y2="1" gradientUnits="objectBoundingBox">
          <stop stopColor="#555473" />
          <stop offset=".48" stopColor="#353551" />
          <stop offset="1" stopColor="#292943" />
        </linearGradient>
      </defs>
      <path d={`${hullRim} ${panelOpening}`} fill={`url(#${metal})`} fillRule="evenodd" />
      <path d={hullRim} fill="none" stroke={`url(#${edge})`} strokeWidth="1.5" />
      <path d={panelOpening} fill="none" stroke="#0d0e1e" strokeWidth="2" />
      <path
        d="M16 62 32 34Q39 18 58 16H346l14-4h315l14 4h249q23 0 32 16l14 24"
        fill="none"
        stroke="#9690b0"
        strokeOpacity=".24"
      />
      <path
        d="M25 450q6 33 32 34h200l16 5h432l15-5h226q23 0 29-19"
        fill="none"
        stroke="#77769c"
        strokeOpacity=".28"
      />
      <path
        d="M109 5v8l-9 5M178 5v8l9 5M831 5v8l-9 5M893 5v8l9 5M109 495v-8l-9-5M178 495v-8l9-5M831 495v-8l-9-5M893 495v-8l9-5"
        fill="none"
        stroke="#141527"
        strokeOpacity=".9"
      />
      <path
        d="M9 99h10m-10 7h10m-10 7h10m962 267h10m-10 7h10m-10 7h10"
        fill="none"
        stroke="#6e6c92"
        strokeOpacity=".4"
        strokeWidth="1.4"
      />
      <path
        className="space-ship__position-light"
        d="M62 13h19"
        stroke="#a0bedb"
        strokeOpacity=".72"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        className="space-ship__position-light"
        d="M918 489h17"
        stroke="#9b95d1"
        strokeOpacity=".68"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}
