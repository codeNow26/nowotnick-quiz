import { useId } from "react";

type EngineProps = {
  id: string;
  x: number;
  y: number;
  scale?: number;
};

function Engine({ id, x, y, scale = 1 }: EngineProps) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <path
        d="M9-20h18l18-11h61q18 0 31 16l9 12-10 20q-9 14-26 14H47L27 21H9Z"
        fill={`url(#${id}-shell)`}
        stroke="#54516f"
        strokeWidth="1.1"
      />
      <path
        d="M11-17h17l19-9h58q15 0 26 11l7 8-46-5H44l-13 7H11Z"
        fill="#62607f"
        fillOpacity=".38"
      />
      <path
        d="M11 13h18l19 11h62q16 0 21-10l10-17-9 13-27 3H44L29 7H11Z"
        fill="#121426"
        fillOpacity=".78"
      />
      <path
        d="M43-24 34-7 35 9l8 13M87-29l-7 13v11m7 21-2 9M113-28l-3 15v20l3 14"
        fill="none"
        stroke="#1c1c34"
        strokeWidth="1.3"
      />
      <path
        d="M49-24h25m15 0h15m-55 47h21"
        fill="none"
        stroke="#a5a1c4"
        strokeOpacity=".38"
        strokeWidth="1.15"
        strokeLinecap="round"
      />
      <path d="M47-9h45l15 4-8 9H47l-7-6Z" fill="#16182c" stroke="#61617e" strokeOpacity=".34" />
      <path
        d="M50-4h32m-32 4h26m11-4h5"
        fill="none"
        stroke="#928fb7"
        strokeOpacity=".44"
        strokeWidth="1.15"
        strokeLinecap="round"
      />
      <path d="M10-20 1-17v34l9 3 12-4v-32Z" fill={`url(#${id}-ceramic)`} stroke="#4b4c6a" />
      <path d="M8-17v34m6-34v34" fill="none" stroke="#25263d" strokeOpacity=".9" />
      <ellipse cx="0" cy="0" rx="8.5" ry="17" fill="#383953" stroke="#9291ab" />
      <ellipse
        cx="0"
        cy="0"
        rx="6.25"
        ry="14"
        fill="#15182c"
        stroke="#8189b7"
        strokeOpacity=".62"
      />
      <ellipse
        className="space-ship__engine-light"
        cx="-.65"
        cy="0"
        rx="4.6"
        ry="11.3"
        fill={`url(#${id}-core)`}
      />
      <path
        className="space-ship__engine-light"
        d="M-2-5v10"
        stroke="#f1e8ff"
        strokeOpacity=".85"
        strokeWidth="1.1"
        strokeLinecap="round"
      />
      <circle cx="29" cy="-14" r="1.35" fill="#7d7a99" />
      <circle cx="29" cy="14" r="1.35" fill="#676587" />
    </g>
  );
}

export function ShipEngines() {
  const id = useId();

  return (
    <svg
      aria-hidden="true"
      focusable="false"
      className="space-ship__engines"
      viewBox="0 0 220 270"
      width="100%"
      height="100%"
    >
      <defs>
        <linearGradient
          id={`${id}-shell`}
          x1="0"
          y1="0"
          x2="0"
          y2="1"
          gradientUnits="objectBoundingBox"
        >
          <stop stopColor="#55516f" />
          <stop offset=".48" stopColor="#373553" />
          <stop offset=".7" stopColor="#292a46" />
          <stop offset="1" stopColor="#1b1b31" />
        </linearGradient>
        <linearGradient
          id={`${id}-fin`}
          x1="0"
          y1="0"
          x2="1"
          y2="1"
          gradientUnits="objectBoundingBox"
        >
          <stop stopColor="#474464" />
          <stop offset=".4" stopColor="#322f50" />
          <stop offset="1" stopColor="#1c1d34" />
        </linearGradient>
        <linearGradient
          id={`${id}-coupler`}
          x1="0"
          y1="0"
          x2="0"
          y2="1"
          gradientUnits="objectBoundingBox"
        >
          <stop stopColor="#4a4666" />
          <stop offset=".18" stopColor="#353350" />
          <stop offset=".52" stopColor="#24253e" />
          <stop offset="1" stopColor="#16192e" />
        </linearGradient>
        <linearGradient
          id={`${id}-ceramic`}
          x1="0"
          y1="0"
          x2="0"
          y2="1"
          gradientUnits="objectBoundingBox"
        >
          <stop stopColor="#6b6c8c" />
          <stop offset=".42" stopColor="#42455f" />
          <stop offset="1" stopColor="#292c45" />
        </linearGradient>
        <radialGradient id={`${id}-core`}>
          <stop stopColor="#f3d9ff" />
          <stop offset=".46" stopColor="#bbb0fc" />
          <stop offset="1" stopColor="#605d9c" />
        </radialGradient>
      </defs>
      <path
        d="M73 33 84 29q9-2 19 2l49 26 56 26 12 35h-94L91 79Z"
        fill={`url(#${id}-fin)`}
        stroke="#595678"
        strokeWidth="1.2"
      />
      <path d="m78 35 17-2 55 27 53 24 8 11-68-22-49-25Z" fill="#918caf" fillOpacity=".15" />
      <path
        className="space-ship__trim"
        d="m85 49 15-3 51 24-5 9m-45-23 13 7"
        fill="none"
        stroke="#17192c"
        strokeOpacity=".7"
      />
      <path
        d="m114 198 47-24 59-3-7 36-67 16-51 26-21 1 11-33Z"
        fill={`url(#${id}-fin)`}
        stroke="#4d4a6b"
        strokeWidth="1.15"
      />
      <path d="m75 249 20-5 48-26 67-19 1 7-64 17-53 27Z" fill="#17182d" fillOpacity=".78" />
      <path
        className="space-ship__trim"
        d="m90 231 7-8 48-24 53-11"
        fill="none"
        stroke="#8581a4"
        strokeOpacity=".27"
      />
      <path
        className="space-ship__position-light"
        d="m77 35 8-2"
        stroke="#b0cee5"
        strokeWidth="1.65"
        strokeLinecap="round"
      />
      <path
        className="space-ship__position-light"
        d="m81 246 8-2"
        stroke="#a99dd5"
        strokeWidth="1.65"
        strokeLinecap="round"
      />
      <path
        d="M90 105 130 72l18-13h72v155h-61l-23-8-43-34-18-32Z"
        fill={`url(#${id}-coupler)`}
        stroke="#50516f"
        strokeWidth="1.3"
      />
      <path d="M109 105h38l26-31h47v47h-59l-31 13H96Z" fill="#555270" fillOpacity=".4" />
      <path d="M92 138h53l26 12h49v55h-57l-26-10-37-29Z" fill="#121529" fillOpacity=".55" />
      <path
        d="m129 112 22-12h43l13 6v44l-12 8h-42l-24-11Z"
        fill="#21243a"
        stroke="#605f83"
        strokeOpacity=".5"
      />
      <path
        d="M147 119h29m-36 7h36m-36 7h36m-29 7h29"
        stroke="#73718e"
        strokeOpacity=".46"
        strokeWidth="1.65"
        strokeLinecap="round"
      />
      <path d="M184 116v26m6-26v26" stroke="#111429" strokeWidth="1.35" />
      <path d="M171 72h49m-58 134h58m-43-46h43" fill="none" stroke="#8d89ab" strokeOpacity=".35" />
      <Engine id={id} x={25} y={81} scale={0.92} />
      <Engine id={id} x={15} y={188} />
      <path
        d="m132 57 16 2-11 13-11 3m18 113 12 1 18 15h-15l-19-9Z"
        fill="#9390ae"
        fillOpacity=".2"
      />
    </svg>
  );
}
