/* ── Plantas técnicas (vista de cima) por tipo de divisão ── */
const FLOOR_PLANS: Record<string, React.ReactNode> = {
  cozinha: <>
    <path d="M43 43 H1 V1 H55 V43 H53"/>
    <path d="M53 43 V33 A10 10 0 0 0 43 43"/>
    <path d="M55 14 H52.5 V28 H55"/>
    <path d="M55 10 H11 V35 H1 M45 1 V10"/>
    <path d="M47.5 7.5 H52.5"/>
    <rect x="25" y="3.5" width="13" height="4.5" rx="1"/>
    <path d="M31.5 3.5 V8"/>
    <circle cx="6" cy="19.5" r="1.9"/><circle cx="6" cy="25.5" r="1.9"/>
    <rect x="19" y="18" width="21" height="8" rx="1"/>
    <circle cx="24" cy="30" r="1.8"/><circle cx="29.5" cy="30" r="1.8"/><circle cx="35" cy="30" r="1.8"/>
  </>,
  casabanho: <>
    <path d="M43 43 H1 V1 H55 V43 H53"/>
    <path d="M53 43 V33 A10 10 0 0 0 43 43"/>
    <path d="M18 43 V40.5 H34 V43"/>
    <rect x="4" y="4" width="28" height="13" rx="2"/>
    <rect x="6.8" y="6.8" width="22.4" height="7.4" rx="3.5"/>
    <circle cx="11" cy="10.5" r="0.7"/>
    <rect x="4" y="25" width="4" height="11" rx="1"/>
    <path d="M8 26.5 H12.5 A4 4 0 0 1 12.5 34.5 H8"/>
    <path d="M55 7 H44.5 V24 H55"/>
    <ellipse cx="49.3" cy="15.5" rx="2.6" ry="4.5"/>
  </>,
  sala: <>
    <path d="M43 43 H1 V1 H55 V43 H53"/>
    <path d="M53 43 V33 A10 10 0 0 0 43 43"/>
    <path d="M55 8 H52.5 V24 H55"/>
    <rect x="5" y="28" width="28" height="11" rx="2"/>
    <path d="M8.5 28 V35.5 H29.5 V28 M19 28 V35.5"/>
    <rect x="12" y="17" width="14" height="6" rx="1"/>
    <path d="M8 1 V5 H30 V1"/>
    <rect x="38" y="13" width="9" height="10" rx="2"/>
    <path d="M38 15.5 H44.5 V20.5 H38"/>
  </>,
  quarto: <>
    <path d="M43 43 H1 V1 H55 V43 H53"/>
    <path d="M53 43 V33 A10 10 0 0 0 43 43"/>
    <path d="M55 14 H52.5 V28 H55"/>
    <path d="M1 35 H32 V43"/>
    <path d="M5 37.2 L6.5 40.8 M9.5 37.2 L11.0 40.8 M14 37.2 L15.5 40.8 M18.5 37.2 L20.0 40.8 M23 37.2 L24.5 40.8 M27 37.2 L28.5 40.8"/>
    <rect x="17" y="3.5" width="22" height="26" rx="2"/>
    <rect x="19.5" y="6" width="7.5" height="5" rx="1"/>
    <rect x="29" y="6" width="7.5" height="5" rx="1"/>
    <path d="M17 14.5 H39 M30 14.5 L39 21"/>
    <rect x="7.5" y="3.5" width="7" height="6.5" rx="1"/>
    <circle cx="11" cy="6.7" r="1.4"/>
    <rect x="41.5" y="3.5" width="7" height="6.5" rx="1"/>
    <circle cx="45" cy="6.7" r="1.4"/>
  </>,
  corredor: <>
    <path d="M1 14 H55 V43 H39 V28 H1 Z" fill="currentColor" fillOpacity="0.08" stroke="none"/>
    <path d="M43 43 H1 V1 H55 V43 H53"/>
    <path d="M53 43 V33 A10 10 0 0 0 43 43"/>
    <path d="M1 14 H8 M16 14 H28 M36 14 H55 M22 1 V14 M1 28 H14 M22 28 H39 V43"/>
    <path d="M8 14 V6 A8 8 0 0 1 16 14 M28 14 V6 A8 8 0 0 1 36 14 M14 28 V36 A8 8 0 0 0 22 28"/>
    <path d="M55 17.5 H50.5 V28 H55"/>
    <circle cx="52.8" cy="22.7" r="0.9"/>
  </>,
  jardim: <>
    <rect x="1" y="1" width="54" height="42"/>
    <rect x="4" y="21" width="32" height="19" rx="2"/>
    <rect x="7" y="24" width="26" height="13" rx="2" fill="currentColor" fillOpacity="0.08"/>
    <path d="M11 29 q2 -2 4 0 t4 0 M20 33 q2 -2 4 0 t4 0"/>
    <path d="M15.5 4.2 A2.6 2.6 0 0 1 19.0 7.2 A2.6 2.6 0 0 1 19.7 11.8 A2.6 2.6 0 0 1 17.3 15.8 A2.6 2.6 0 0 1 12.9 17.3 A2.6 2.6 0 0 1 8.5 15.6 A2.6 2.6 0 0 1 6.3 11.5 A2.6 2.6 0 0 1 7.2 7.0 A2.6 2.6 0 0 1 10.8 4.1 A2.6 2.6 0 0 1 15.5 4.2 Z" fill="currentColor" fillOpacity="0.08"/>
    <path d="M13.0 10.5 L13.0 6.8 M13.0 10.5 L16.6 9.3 M13.0 10.5 L15.2 13.5 M13.0 10.5 L10.8 13.5 M13.0 10.5 L9.4 9.3 "/>
    <path d="M29.3 4.6 A1.7 1.7 0 0 1 31.4 6.9 A1.7 1.7 0 0 1 31.0 10.0 A1.7 1.7 0 0 1 28.3 11.6 A1.7 1.7 0 0 1 25.4 10.5 A1.7 1.7 0 0 1 24.4 7.5 A1.7 1.7 0 0 1 26.2 4.9 A1.7 1.7 0 0 1 29.3 4.6 Z" fill="currentColor" fillOpacity="0.08"/>
    <path d="M48.6 4.8 A1.9 1.9 0 0 1 51.1 7.2 A1.9 1.9 0 0 1 51.2 10.6 A1.9 1.9 0 0 1 48.8 13.1 A1.9 1.9 0 0 1 45.4 13.2 A1.9 1.9 0 0 1 42.9 10.8 A1.9 1.9 0 0 1 42.8 7.4 A1.9 1.9 0 0 1 45.2 4.9 A1.9 1.9 0 0 1 48.6 4.8 Z" fill="currentColor" fillOpacity="0.08"/>
    <rect x="41" y="22" width="11" height="6" rx="1"/>
    <path d="M48 22 V28"/>
    <rect x="41" y="32" width="11" height="6" rx="1"/>
    <path d="M48 32 V38"/>
  </>,
  outros: <>
    <path d="M25 1 H55 V23 H25 Z" fill="currentColor" fillOpacity="0.08" stroke="none"/>
    <path d="M43 43 H1 V1 H55 V43 H53"/>
    <path d="M53 43 V33 A10 10 0 0 0 43 43"/>
    <path d="M25 1 V9 M25 17 V43 M1 25 H10 M18 25 H25 M25 23 H33 M41 23 H55"/>
    <path d="M25 17 H17 A8 8 0 0 1 25 9"/>
    <path d="M10 25 V33 A8 8 0 0 0 18 25"/>
    <path d="M40 7.5 V16.5 M35.5 12 H44.5"/>
  </>,
  pavimentos: <>
    <rect x="1" y="1" width="54" height="42"/>
    <g fill="currentColor" fillOpacity="0.08">
      <path d="M55 1 L55 10 L46 1 Z"/>
      <path d="M46 1 L55 10 L55 19 L41.5 5.5 Z"/>
      <path d="M37 1 L32.5 5.5 L28 1 Z"/>
      <path d="M46 10 L55 19 L55 28 L41.5 14.5 Z"/>
      <path d="M28 1 L32.5 5.5 L28 10 L19 1 Z"/>
      <path d="M46 1 L32.5 14.5 L28 10 L37 1 Z"/>
      <path d="M19 1 L32.5 14.5 L28 19 L14.5 5.5 Z"/>
      <path d="M41.5 5.5 L46 10 L32.5 23.5 L28 19 Z"/>
      <path d="M10 1 L5.5 5.5 L1 1 Z"/>
      <path d="M19 10 L32.5 23.5 L28 28 L14.5 14.5 Z"/>
      <path d="M1 1 L5.5 5.5 L1 10 Z"/>
      <path d="M19 1 L5.5 14.5 L1 10 L10 1 Z"/>
      <path d="M1 10 L5.5 14.5 L1 19 Z"/>
      <path d="M14.5 5.5 L19 10 L5.5 23.5 L1 19 Z"/>
      <path d="M1 19 L5.5 23.5 L1 28 Z"/>
    </g>
    <path d="M41.5 19.5 L46 24 L32.5 37.5 L28 33 Z"/>
  </>,
  pintura: <>
    <path d="M1 1 H33 V19 H13 V26 H15 V43 H1 Z" fill="currentColor" fillOpacity="0.08" stroke="none"/>
    <rect x="1" y="1" width="54" height="42"/>
    <path d="M33 1 V19 M15 26 V43"/>
    <rect x="13" y="19" width="22" height="7" rx="1.5"/>
    <path d="M35 22.5 H40 V30 H26 V32"/>
    <rect x="24" y="32" width="4" height="8" rx="1.5"/>
  </>,
  eletricidade: <>
    <path d="M24 1 H32 V14 H24 Z" fill="currentColor" fillOpacity="0.08" stroke="none"/>
    <rect x="1" y="1" width="54" height="42"/>
    <path d="M24 1 V14 M32 1 V14 M28 1 V14"/>
    <rect x="8" y="14" width="40" height="20" rx="2"/>
    <path d="M28 14 V34"/>
    <circle cx="18" cy="24" r="6.5"/>
    <circle cx="15.5" cy="24" r="0.8"/><circle cx="20.5" cy="24" r="0.8"/>
    <rect x="33" y="18" width="10" height="12" rx="1"/>
    <path d="M33 24 H43"/>
  </>,
  canalizacao: <>
    <path d="M10 1 V9 H16 V1 Z M10 13 V28 A6 6 0 0 0 16 34 H43 V28 H36 V19 H30 V28 H18 A2 2 0 0 1 16 26 V13 Z M47 28 H55 V34 H47 Z" fill="currentColor" fillOpacity="0.08" stroke="none"/>
    <rect x="1" y="1" width="54" height="42"/>
    <path d="M10 1 V9 M10 13 V28 A6 6 0 0 0 16 34 H43 M47 34 H55 M16 1 V9 M16 13 V26 A2 2 0 0 0 18 28 H30 V19 M36 19 V28 H43 M47 28 H55"/>
    <rect x="8" y="9" width="10" height="4" rx="1"/>
    <rect x="43" y="26" width="4" height="10" rx="1"/>
    <rect x="28" y="15" width="10" height="4" rx="1"/>
    <path d="M33 15 V11"/>
    <rect x="26.5" y="7.5" width="13" height="3.5" rx="1.7"/>
  </>,
  janelas: <>
    <rect x="1" y="1" width="54" height="42"/>
    <path d="M30 1 V43 M39 1 V43"/>
    <rect x="5" y="5" width="21" height="34" fill="currentColor" fillOpacity="0.08"/>
    <path d="M30 5 H35 V39 H30" fill="currentColor" fillOpacity="0.08"/>
    <path d="M11 21 L19 11.5 M11 28.5 L19 19"/>
    <path d="M42.5 22 H51 M48 19 L51 22 L48 25"/>
  </>,
  escritorio: <>
    <rect x="1" y="1" width="54" height="42"/>
    <rect x="8" y="14" width="38" height="20" rx="1"/>
    <rect x="20" y="8" width="14" height="6" rx="1"/>
    <path d="M8 30 H46"/>
    <rect x="14" y="35" width="26" height="4" rx="1"/>
    <circle cx="15" cy="19" r="1.5"/>
    <circle cx="15" cy="24" r="1.5"/>
  </>,
  garagem: <>
    <rect x="1" y="1" width="54" height="42"/>
    <path d="M1 20 H55"/>
    <path d="M8 1 V20 M16 1 V20 M24 1 V20 M32 1 V20 M40 1 V20 M48 1 V20"/>
    <ellipse cx="17" cy="32" rx="7" ry="4"/>
    <ellipse cx="37" cy="32" rx="7" ry="4"/>
    <rect x="10" y="28" width="34" height="8" rx="1"/>
  </>,
};

const GENERIC_PLAN = <>
  <rect x="1" y="1" width="54" height="42"/>
  <path d="M28 22 m-8 0 a8 8 0 1 0 16 0 a8 8 0 1 0 -16 0"/>
</>;

export default function FloorPlan({ type, className }: { type?: string; className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 56 44"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {(type && FLOOR_PLANS[type]) || GENERIC_PLAN}
    </svg>
  );
}
