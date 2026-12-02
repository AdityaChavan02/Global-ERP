/**
 * A small moving face that shows what the person is about to do. The camera view is mirrored like a mirror, so
 * "left" here moves to the left of the screen.
 */
export type FaceAction = "straight" | "turn_left" | "turn_right" | "blink";

const CSS = `
@keyframes fd-left { 0%, 15% { transform: translateX(0) } 50%, 75% { transform: translateX(-17px) } 100% { transform: translateX(0) } }
@keyframes fd-right { 0%, 15% { transform: translateX(0) } 50%, 75% { transform: translateX(17px) } 100% { transform: translateX(0) } }
@keyframes fd-blink { 0%, 30% { transform: scaleY(1) } 40%, 70% { transform: scaleY(.08) } 80%, 100% { transform: scaleY(1) } }
@keyframes fd-arrow { 0%, 15% { opacity: .2 } 50%, 75% { opacity: 1 } 100% { opacity: .2 } }
@keyframes fd-pulse { 0%, 100% { transform: scale(1) } 50% { transform: scale(1.06) } }
.fd-turn_left .fd-features { animation: fd-left 1.8s ease-in-out infinite }
.fd-turn_right .fd-features { animation: fd-right 1.8s ease-in-out infinite }
.fd-blink .fd-eye { animation: fd-blink 1.8s ease-in-out infinite; transform-box: fill-box; transform-origin: center }
.fd-straight .fd-head { animation: fd-pulse 1.8s ease-in-out infinite; transform-origin: 60px 60px }
.fd-arrow { animation: fd-arrow 1.8s ease-in-out infinite }
`;

export default function FaceDemo({ action, className = "h-24 w-24" }: { action: FaceAction; className?: string }) {
  return (
    <svg viewBox="0 0 120 120" className={`fd-${action} ${className} text-primary`} aria-hidden>
      <style>{CSS}</style>
      <g className="fd-head">
        <ellipse cx="60" cy="60" rx="34" ry="44" fill="#fde7d3" stroke="currentColor" strokeWidth="3" />
        <g className="fd-features" fill="#1f2937">
          <ellipse className="fd-eye" cx="47" cy="50" rx="5" ry="6" />
          <ellipse className="fd-eye" cx="73" cy="50" rx="5" ry="6" />
          <path d="M60 56 v16 h-5" fill="none" stroke="#1f2937" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M48 84 q12 8 24 0" fill="none" stroke="#1f2937" strokeWidth="3" strokeLinecap="round" />
        </g>
      </g>
      {action === "turn_left" && <path className="fd-arrow" d="M20 60 H4 m7 -8 -8 8 8 8" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />}
      {action === "turn_right" && <path className="fd-arrow" d="M100 60 h16 m-7 -8 8 8 -8 8" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />}
    </svg>
  );
}
