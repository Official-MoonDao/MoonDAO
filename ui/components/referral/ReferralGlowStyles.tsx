/** Same glow and shine as the share buttons in the games. */
const GLOW_CSS = `
@keyframes referral-spin { to { transform: translate(-50%, -50%) rotate(360deg); } }
@keyframes referral-glow { 0%, 100% { box-shadow: 0 0 10px 0 rgba(249, 185, 92, 0.25); } 50% { box-shadow: 0 0 28px 4px rgba(249, 185, 92, 0.5); } }
@keyframes referral-shine { 0% { transform: translateX(-140%) skewX(-20deg); } 55%, 100% { transform: translateX(320%) skewX(-20deg); } }
.referral-glow { animation: referral-glow 2.4s ease-in-out infinite; }
.referral-ring::before { content: ''; position: absolute; top: 50%; left: 50%; width: 300%; aspect-ratio: 1; transform: translate(-50%, -50%); background: conic-gradient(#F9B95C, #425EEB, #22d3ee, #6C407D, #F9B95C); animation: referral-spin 6s linear infinite; }
.referral-shine::after { content: ''; position: absolute; top: 0; bottom: 0; left: 0; width: 38%; background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.45), transparent); animation: referral-shine 2.8s ease-in-out infinite; pointer-events: none; }
@media (prefers-reduced-motion: reduce) { .referral-glow, .referral-ring::before, .referral-shine::after { animation: none; } .referral-shine::after { display: none; } }
`

export default function ReferralGlowStyles() {
  return <style dangerouslySetInnerHTML={{ __html: GLOW_CSS }} />
}
