// @map Small glowing trend line next to the big revenue number.

// height: taller boxes make a steeper line (the width is always 200 units, scaled by CSS).
type Props = { values: number[]; label: string; height?: number };

// Turns points into one smooth curve (Catmull-Rom spline written as cubic Bézier curves).
function smoothPath(points: number[][], start = "M") {
  if (points.length < 2) return `${start}${points[0][0]},${points[0][1]}`;
  let d = `${start}${points[0][0].toFixed(1)},${points[0][1].toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] ?? points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] ?? p2;
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += ` C${c1x.toFixed(1)},${c1y.toFixed(1)} ${c2x.toFixed(1)},${c2y.toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  return d;
}

// A line that is thin at the tail and thick at the head, like a comet.
// SVG strokes have one width, so we draw the outline of the line and fill it instead.
function taperedPath(points: number[][], tail: number, head: number) {
  const n = points.length;
  const top: number[][] = [];
  const bottom: number[][] = [];
  points.forEach(([px, py], i) => {
    // Direction of the line here, from the point before to the point after.
    const a = points[Math.max(i - 1, 0)];
    const b = points[Math.min(i + 1, n - 1)];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    // Normal: points straight out to the side of the line.
    const nx = -(b[1] - a[1]) / len;
    const ny = (b[0] - a[0]) / len;
    const half = (tail + (head - tail) * (i / Math.max(n - 1, 1))) / 2;
    top.push([px + nx * half, py + ny * half]);
    bottom.push([px - nx * half, py - ny * half]);
  });
  // Go along the top edge, come back along the bottom edge, close the shape.
  return `${smoothPath(top)} ${smoothPath(bottom.reverse(), "L")} Z`;
}

export default function Sparkline({ values, label, height = 56 }: Props) {
  const w = 200;
  const h = height;
  const pad = 8;
  const max = Math.max(...values, 1);
  const stepX = (w - 2 * pad) / Math.max(values.length - 1, 1);
  const points = values.map((v, i) => [pad + i * stepX, h - pad - (v / max) * (h - 2 * pad)]);
  const line = taperedPath(points, 0.4, 3);

  // Bright four point star on the head of the line (today).
  const [x, y] = points[points.length - 1];
  // Tilt the star so one ray points the way the line travels, like the head of a comet.
  // The direction comes from the last third of the line; if that part is flat, from the whole line.
  const from = (i: number) => Math.atan2(y - points[i][1], x - points[i][0]) * (180 / Math.PI);
  const recent = from(Math.floor(((points.length - 1) * 2) / 3));
  const tilt = recent !== 0 ? recent : from(0);
  // Slim rays: the corners between the tips sit very close to the center (12 % of the ray).
  const star = (r: number) => {
    const i = r * 0.12;
    return `M${x},${y - r} L${x + i},${y - i} L${x + r},${y} L${x + i},${y + i} L${x},${y + r} L${x - i},${y + i} L${x - r},${y} L${x - i},${y - i}Z`;
  };

  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={label} className="shrink-0 overflow-visible">
      <defs>
        {/* Brightest at the head (today, on the right), a little dimmer towards the tail. */}
        <linearGradient id="spark-fade" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" style={{ stopColor: "var(--glint)", stopOpacity: 0.70 }} />
          <stop offset="1" style={{ stopColor: "var(--glint)", stopOpacity: 1 }} />
        </linearGradient>
        {/* Glow: a tight blur and a small soft spread behind the sharp line. */}
        <filter id="spark-glow" x="-20%" y="-100%" width="140%" height="300%">
          <feGaussianBlur in="SourceGraphic" stdDeviation="1.2" result="near" />
          <feGaussianBlur in="SourceGraphic" stdDeviation="3.5" result="far" />
          <feMerge>
            <feMergeNode in="far" />
            <feMergeNode in="near" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        {/* Turquoise halo for the star: a tight and a wide blur stacked. */}
        <filter id="star-glow" x="-200%" y="-200%" width="500%" height="500%">
          <feGaussianBlur in="SourceGraphic" stdDeviation="2" result="near" />
          <feGaussianBlur in="SourceGraphic" stdDeviation="5" result="far" />
          <feMerge>
            <feMergeNode in="far" />
            <feMergeNode in="near" />
            <feMergeNode in="near" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        {/* White light leaking out of the core, so the star edge looks soft. */}
        <filter id="star-core" x="-100%" y="-100%" width="300%" height="300%">
          <feGaussianBlur stdDeviation="1.2" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <path d={line} fill="url(#spark-fade)" filter="url(#spark-glow)" />
      {/* Turquoise halo behind, glowing white core on top. */}
      <g transform={`rotate(${tilt.toFixed(1)} ${x} ${y})`}>
        <path d={star(10)} filter="url(#star-glow)" style={{ fill: "var(--glint)" }} />
        <path d={star(7)} fill="#fff" filter="url(#star-core)" />
      </g>
    </svg>
  );
}