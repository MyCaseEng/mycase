// CaseOrder identity, drawn as plain SVG (no image files), in the current text color.
// Mark: an open ring, the letter C, and an O that is a magnifying glass whose handle leaves the ring.
// Wordmark: CASEORDER in thin single-line capitals (E and D without a stem).
import { BRAND } from "@/lib/brand";

const G = 26;
const glyph: Record<string, (x: number) => string> = {
  C: (x) => `M${x + 40} 0H${x + 20}A20 20 0 0 0 ${x + 20} 40H${x + 40}`,
  A: (x) => `M${x} 40L${x + 20} 0L${x + 40} 40`,
  S: (x) =>
    `M${x + 40} 0H${x + 10}A10 10 0 0 0 ${x + 10} 20H${x + 30}A10 10 0 0 1 ${x + 30} 40H${x}`,
  E: (x) => `M${x} 0H${x + 40}M${x} 20H${x + 40}M${x} 40H${x + 40}`,
  O: (x) => `M${x + 20} 0A20 20 0 1 1 ${x + 20} 40A20 20 0 1 1 ${x + 20} 0`,
  R: (x) =>
    `M${x} 40V0H${x + 25}A10 10 0 0 1 ${x + 25} 20H${x}M${x + 22} 20L${x + 40} 40`,
  D: (x) => `M${x} 0H${x + 20}A20 20 0 0 1 ${x + 20} 40H${x}`,
};
const WORD = "CASEORDER".split("");
const WORD_W = WORD.length * 40 + (WORD.length - 1) * G;
const WORD_D = WORD.map((ch, i) => glyph[ch](i * (40 + G))).join("");

/** The round mark. `bold` thickens the lines for small sizes (icons, menus). */
export function LogoMark({
  size = 40,
  bold = size < 64,
  badge = false,
  badgeColor = "#141414",
  className = "",
}: {
  size?: number;
  bold?: boolean;
  /** white mark inside a filled black disc (the app icon look) */
  badge?: boolean;
  /** the disc color; "var(--brand)" follows the office theme */
  badgeColor?: string;
  className?: string;
}) {
  const ring = bold ? 6 : 4;
  const line = bold ? 7 : 5;
  const neck = bold ? 5 : 3.6;
  const grip = bold ? 11 : 8.5;
  const neckX = 13 + line / 2 + 2.5; // a small gap between the lens and the neck
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      className={className}
      role="img"
      aria-label={BRAND.name}
      style={badge ? { color: "#ffffff" } : undefined}
    >
      {badge && <circle cx="50" cy="50" r="50" fill={badgeColor} />}
      <g transform={badge ? "translate(9 9) scale(0.82)" : undefined}>
        <circle
          cx="50"
          cy="50"
          r="44"
          fill="none"
          stroke="currentColor"
          strokeWidth={ring}
          strokeDasharray="264.2 12.3"
          transform="rotate(39 50 50)"
        />
        <path
          d="M45 35H36A13 13 0 0 0 36 61H45"
          fill="none"
          stroke="currentColor"
          strokeWidth={line}
        />
        <circle
          cx="63"
          cy="48"
          r="13"
          fill="none"
          stroke="currentColor"
          strokeWidth={line}
        />
        {!bold && (
          <path
            d="M55.5 45.3A8 8 0 0 1 60.3 40.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        )}
        {/* Handle: a thin neck (apart from the lens), then a thick rectangular grip. */}
        <g transform="translate(63 48) rotate(45)" fill="currentColor">
          <rect x={neckX} y={-neck / 2} width="6" height={neck} />
          <rect x={neckX + 6} y={-grip / 2} width={46 - neckX - 6} height={grip} rx="1.2" />
        </g>
      </g>
    </svg>
  );
}

/** CASEORDER in the logo's thin capitals. */
export function Wordmark({
  width = 200,
  className = "",
}: {
  width?: number;
  className?: string;
}) {
  const h = Math.round(((width * 46) / (WORD_W + 6)) * 10) / 10;
  const sw = width < 160 ? 5 : width < 300 ? 4.2 : 3.6; // a little heavier when small, so it stays readable
  return (
    <svg
      width={width}
      height={h}
      viewBox={`-3 -3 ${WORD_W + 6} 46`}
      className={className}
      role="img"
      aria-label={BRAND.name}
    >
      <path
        d={WORD_D}
        fill="none"
        stroke="currentColor"
        strokeWidth={sw}
        strokeLinecap="square"
      />
    </svg>
  );
}

/** The full logo: mark, CASEORDER, the Arabic line between two rules, and the English line. */
export function LogoFull({
  width = 300,
  className = "",
}: {
  width?: number;
  className?: string;
}) {
  return (
    <div
      className={`flex flex-col items-center ${className}`}
      style={{ width }}
    >
      <LogoMark size={Math.round(width * 0.3)} bold={false} />
      <Wordmark width={width} className="mt-[7%]" />
      <div className="mt-3 flex w-full items-center gap-3">
        <span className="h-px flex-1 bg-current opacity-50" />
        <span
          className="whitespace-nowrap font-messiri font-medium leading-relaxed"
          style={{ fontSize: Math.round(width * 0.056) }}
        >
          {BRAND.tagline}
        </span>
        <span className="h-px flex-1 bg-current opacity-50" />
      </div>
      <div
        dir="ltr"
        className="mt-1 whitespace-nowrap opacity-70"
        style={{
          fontSize: Math.max(8, Math.round(width * 0.028)),
          letterSpacing: "0.45em",
          paddingLeft: "0.45em",
        }}
      >
        {BRAND.taglineEn.toUpperCase()}
      </div>
    </div>
  );
}
