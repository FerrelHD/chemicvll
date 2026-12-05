// Tiny dependency-free confetti burst from a click point.
const COLORS = ['#FF6B00', '#A387F6', '#34D399', '#FBBF24', '#FB7185'];

export function burstConfetti(x: number, y: number, count = 16): void {
  if (typeof window === 'undefined') return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  for (let i = 0; i < count; i++) {
    const piece = document.createElement('span');
    const size = 5 + Math.random() * 5;
    Object.assign(piece.style, {
      position: 'fixed',
      left: `${x}px`,
      top: `${y}px`,
      width: `${size}px`,
      height: `${size * (Math.random() > 0.5 ? 1 : 0.5)}px`,
      background: COLORS[i % COLORS.length],
      borderRadius: Math.random() > 0.5 ? '9999px' : '2px',
      pointerEvents: 'none',
      zIndex: '9999',
    });
    document.body.appendChild(piece);

    const angle = (Math.PI * 2 * i) / count + Math.random() * 0.5;
    const dist = 40 + Math.random() * 50;
    const dx = Math.cos(angle) * dist;
    const dy = Math.sin(angle) * dist - 30;

    piece
      .animate(
        [
          { transform: 'translate(-50%, -50%) scale(1) rotate(0deg)', opacity: 1 },
          {
            transform: `translate(${dx}px, ${dy + 60}px) scale(0.6) rotate(${Math.random() * 540}deg)`,
            opacity: 0,
          },
        ],
        { duration: 700 + Math.random() * 300, easing: 'cubic-bezier(.2,.8,.3,1)' }
      )
      .finished.finally(() => piece.remove());
  }
}
