/** A Norman door: the handle says pull, the sign says push. */
export function Door({ trying }: { trying: boolean }) {
  return (
    <svg
      className="door"
      data-trying={trying}
      viewBox="0 0 220 340"
      role="img"
      aria-label="A door with a pull handle and a sign that says push"
    >
      <path className="door-frame" d="M0 340V0h220v340h-14V14H14v326z" />
      <g className="door-leaf">
        <rect className="door-paint" x="14" y="14" width="192" height="326" />
        <rect className="door-glass" x="44" y="42" width="84" height="116" rx="3" />
        <path className="door-steel" d="M158 118h18v8h-6v88h6v8h-18v-8h4v-88h-4z" />
        <rect className="door-steel" x="50" y="182" width="72" height="30" rx="2" />
        <text className="door-sign" x="86" y="203" textAnchor="middle">
          Push
        </text>
        <rect className="door-steel" x="26" y="296" width="168" height="32" rx="1" />
      </g>
    </svg>
  );
}
