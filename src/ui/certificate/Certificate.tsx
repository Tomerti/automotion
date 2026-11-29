import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { formatCertificateDate } from './certificateData';
import './certificate.css';

/** The drawing's size in user units: LinkedIn's preview shape (about 1.91 : 1), twice the mockup. */
const W = 1040;
const H = 544;
const CX = W / 2;

const INK = 'var(--av-ink, #1c2333)';
const MUTED = 'var(--av-ink-muted, #5a6375)';
const RUN = 'var(--av-run, #d9480f)';
const RUN_SOFT = 'var(--av-highlighter-soft, #fff0e1)';
const BAND = 'var(--av-highlighter-band, #f7670726)';
const SEAL_ORANGE = 'var(--av-highlighter, #f76707)';
const GREEN = 'var(--av-green, #1c7a47)';
const GREEN_SOFT = '#e3f3ea';
const FONT = 'var(--av-font-ui, Geist, system-ui, sans-serif)';
const MONO = 'var(--av-font-symbol, "IBM Plex Mono", monospace)';

/** The name's size, and the widest it may be before it shrinks: clear of the transition's states. */
const NAME_SIZE = 64;
const NAME_MAX_WIDTH = 600;

/** Vertical layout (baselines and centres). */
const SEAL_Y = 142;
const SEAL_SIZE = 112;
const LEAD_Y = 254;
/** High enough that descenders (g, j, p, y) clear the transition's band under the name. */
const NAME_Y = 328;
const RUN_Y = 362;
const LINE_Y = 412;
const DATE_Y = 452;
const START_X = CX - 332;
const ACCEPT_X = CX + 332;
const STATE_R = 20;

/** A scalloped edge of `n` bumps around (60, 60), between radii `r1` and `r2`. */
function rosette(n: number, r1: number, r2: number): string {
  const at = (a: number, r: number): string =>
    `${(60 + r * Math.cos(a)).toFixed(2)} ${(60 + r * Math.sin(a)).toFixed(2)}`;
  let d = `M${at(0, r1)}`;
  for (let i = 1; i <= n; i++) {
    d += `Q${at(((i - 0.5) / n) * 2 * Math.PI, r2)} ${at((i / n) * 2 * Math.PI, r1)}`;
  }
  return `${d}Z`;
}
const ROSETTE = rosette(30, 55, 61);

/** The first strong character is Hebrew or Arabic. */
const RTL = /^[^A-Za-z֐-ࣿ]*[֐-ࣿ]/;

/** The rosette with its ribbons, ring text and the AutoMotion mark, drawn in a 120 × 120 box. */
function Seal({ ringId }: { ringId: string }): React.JSX.Element {
  const s = SEAL_SIZE / 120;
  return (
    <g transform={`translate(${CX - SEAL_SIZE / 2} ${SEAL_Y - SEAL_SIZE / 2}) scale(${s})`}>
      <defs>
        <path id={ringId} d="M60 60m-43 0a43 43 0 1 1 86 0a43 43 0 1 1-86 0" />
      </defs>
      <path d="M42 92L30 140L42 132L50 144L60 100Z" fill="#d9480f" />
      <path d="M78 92L90 140L78 132L70 144L60 100Z" fill="#b8390a" />
      <path d={ROSETTE} fill={RUN_SOFT} stroke={RUN} strokeWidth={2.2} strokeLinejoin="round" />
      <circle
        cx={60}
        cy={60}
        r={51}
        fill="none"
        stroke={RUN}
        strokeWidth={1}
        strokeDasharray="2 3"
      />
      <circle cx={60} cy={60} r={34} fill="#fff" stroke={RUN} strokeWidth={2} />
      <text fontFamily={MONO} fontSize={9.5} fontWeight={500} fill={RUN} letterSpacing={0.8}>
        <textPath href={`#${ringId}`} textLength={266} lengthAdjust="spacing">
          accepted · 7 of 7 lessons · accepted · 7 of 7 lessons ·
        </textPath>
      </text>
      <g
        transform="translate(36.5 33) scale(0.74)"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path
          d="M34.17 22.08L42.98 11.75A8 8 0 1 1 54.86 22.45L49.64 27.94"
          stroke={SEAL_ORANGE}
          strokeWidth={4.5}
        />
        <path
          d="M45.5 32.29L46.45 24.91L52.83 30.97z"
          fill={SEAL_ORANGE}
          stroke={SEAL_ORANGE}
          strokeWidth={2}
        />
        <circle cx={31} cy={37} r={13} stroke={INK} strokeWidth={4.5} fill="#fff" />
        <circle cx={31} cy={37} r={5.75} stroke={INK} strokeWidth={4} />
        <path d="M4 37H9" stroke={INK} strokeWidth={4.5} />
        <path d="M15.5 37L9 42L9 32z" fill={INK} stroke={INK} strokeWidth={2} />
      </g>
    </g>
  );
}

/** A small accepting state in a corner of the inner border. */
function Corner({ x, y }: { x: number; y: number }): React.JSX.Element {
  return (
    <g fill="none" stroke={RUN}>
      <circle cx={x} cy={y} r={12} fill={RUN_SOFT} strokeWidth={3} />
      <circle cx={x} cy={y} r={7} strokeWidth={2.4} />
    </g>
  );
}

/** The name grows no wider than `NAME_MAX_WIDTH`: it shrinks once measured (not in jsdom). */
function useNameSize(name: string): [React.RefObject<SVGTextElement | null>, number] {
  const ref = useRef<SVGTextElement>(null);
  const [size, setSize] = useState(NAME_SIZE);
  const [fontsReady, setFontsReady] = useState(0);
  useEffect(() => {
    let live = true;
    void document.fonts?.ready.then(() => live && setFontsReady((n) => n + 1));
    return () => {
      live = false;
    };
  }, []);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof el.getComputedTextLength !== 'function') return;
    const width = el.getComputedTextLength();
    if (width <= 0) return;
    const atFullSize = (width * NAME_SIZE) / size;
    setSize(Math.min(NAME_SIZE, (NAME_SIZE * NAME_MAX_WIDTH) / atFullSize));
    // `size` is read to undo the current shrink; re-measuring on its own change would loop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name, fontsReady]);
  return [ref, size];
}

/**
 * The certificate for finishing every lesson, as one SVG. Always in the light palette (inside
 * `.av-theme-light`), also in the dark theme. Used by the popup and the certificate page.
 */
export function Certificate({ name, date }: { name: string; date: string }): React.JSX.Element {
  const ringId = `av-cert-ring-${useId().replace(/[^\w-]/g, '')}`;
  const arrowId = `${ringId}-arrow`;
  const shown = name.trim() === '' ? null : name;
  const [nameRef, nameSize] = useNameSize(shown ?? '');
  return (
    <div className="av-theme-light av-certificate">
      <svg
        data-testid="certificate"
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`Certificate: ${shown ?? 'Your name'} finished all seven AutoMotion lessons`}
      >
        <defs>
          <marker
            id={arrowId}
            viewBox="0 0 10 10"
            refX={9}
            refY={5}
            markerWidth={14}
            markerHeight={14}
            markerUnits="userSpaceOnUse"
            orient="auto"
          >
            <path d="M0 0L10 5L0 10z" fill={RUN} />
          </marker>
        </defs>
        <rect width={W} height={H} rx={28} fill="var(--av-surface, #fcfcfa)" />
        <rect
          x={20}
          y={20}
          width={W - 40}
          height={H - 40}
          rx={18}
          fill="none"
          stroke={INK}
          strokeWidth={4}
        />
        <rect
          x={30}
          y={30}
          width={W - 60}
          height={H - 60}
          rx={12}
          fill="none"
          stroke={INK}
          strokeWidth={2}
        />
        <Corner x={56} y={56} />
        <Corner x={W - 56} y={56} />
        <Corner x={56} y={H - 56} />
        <Corner x={W - 56} y={H - 56} />
        <Seal ringId={ringId} />
        <g fontFamily={FONT} textAnchor="middle">
          <text x={CX} y={LEAD_Y} fontSize={26} fill={MUTED}>
            AutoMotion certifies that
          </text>
          <text
            ref={nameRef}
            data-testid="certificate-name"
            data-placeholder={shown ? undefined : 'true'}
            x={CX}
            y={NAME_Y}
            fontSize={nameSize}
            fontWeight={700}
            letterSpacing={-1.6}
            fill={shown ? INK : MUTED}
            direction={shown && RTL.test(shown) ? 'rtl' : 'ltr'}
          >
            {shown ?? 'Your name'}
          </text>
          <text x={CX} y={LINE_Y} fontSize={28} fill={INK}>
            has finished all seven lessons on finite automata
          </text>
          <text data-testid="certificate-date" x={CX} y={DATE_Y} fontSize={24} fill={MUTED}>
            {formatCertificateDate(date)}
          </text>
        </g>
        {/* One transition, as a run has just taken it, with the name as its label. */}
        <path
          d={`M${START_X - 52} ${RUN_Y}H${START_X - STATE_R - 3}`}
          stroke={RUN}
          strokeWidth={3.4}
          markerEnd={`url(#${arrowId})`}
        />
        <path
          data-testid="certificate-band"
          d={`M${START_X + STATE_R} ${RUN_Y}H${ACCEPT_X - STATE_R}`}
          stroke={BAND}
          strokeWidth={18}
          strokeLinecap="round"
        />
        <path
          d={`M${START_X + STATE_R + 2} ${RUN_Y}H${ACCEPT_X - STATE_R - 2}`}
          stroke={RUN}
          strokeWidth={3.6}
          markerEnd={`url(#${arrowId})`}
        />
        <circle
          cx={START_X}
          cy={RUN_Y}
          r={STATE_R}
          fill={RUN_SOFT}
          stroke={RUN}
          strokeWidth={3.6}
        />
        <circle
          cx={ACCEPT_X}
          cy={RUN_Y}
          r={STATE_R}
          fill={GREEN_SOFT}
          stroke={GREEN}
          strokeWidth={3.6}
        />
        <circle
          cx={ACCEPT_X}
          cy={RUN_Y}
          r={STATE_R - 7}
          fill="none"
          stroke={GREEN}
          strokeWidth={2.8}
        />
      </svg>
    </div>
  );
}
