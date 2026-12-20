import { memo } from "react";
// The same seeded ridgelines render on every visit. All coordinates are in poster units.
export default memo(function Landscape() {
  let seed = 975;
  function random() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  function ridge(heights: number[], color: string, rough: number, trees = 0) {
    const num = 900;
    const values: number[] = [];
    let offset = 0;
    for (let i = 0; i <= num; i++) {
      const j = (i / num) * (heights.length - 1),
        a = Math.floor(j),
        t = j - a;
      offset = offset * 0.935 + (random() - 0.5) * rough;
      values.push(heights[a] * (1 - t) + (heights[a + 1] ?? 0) * t + offset);
    }
    const points = values.map((y, x) => x + "," + Math.round(y)).join(" ");
    let forest = "";
    if (trees)
      for (let x = 0; x < num; x += 2) {
        const h = Math.round(trees * (0.15 + random() ** 3)),
          y = Math.round(values[x]);
        forest +=
          "M" +
          x +
          " " +
          (y - h) +
          "l" +
          -h * 0.14 +
          " " +
          (h + 5) +
          "h" +
          h * 0.28 +
          "Z";
      }
    return (
      <g fill={color}>
        <polygon points={"0,1200 " + points + " 900,1200"} />
        <path d={forest} />
      </g>
    );
  }
  return (
    <aside aria-hidden="true" className="poster">
      <svg viewBox="0 0 900 1200" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id="sky" x2="0" y2="1">
            <stop stopColor="#5136cc" />
            <stop offset=".28" stopColor="#ac91fa" />
            <stop offset=".445" stopColor="#ffc7bf" />
            <stop offset=".55" stopColor="#ffdfa7" />
          </linearGradient>
          <linearGradient id="lake" x2=".1" y2="1">
            <stop stopColor="#ffdbba" />
            <stop offset=".45" stopColor="#d5a6f9" />
            <stop offset="1" stopColor="#7d62ee" />
          </linearGradient>
          <radialGradient id="glow">
            <stop stopColor="#ffe4a1" stopOpacity=".85" />
            <stop offset="1" stopColor="#ffbbac" stopOpacity="0" />
          </radialGradient>
          <filter id="grain">
            <feTurbulence
              type="fractalNoise"
              baseFrequency=".68"
              numOctaves="3"
              stitchTiles="stitch"
            />
          </filter>
        </defs>
        <path fill="url(#sky)" d="M0 0H900V1200H0Z" />
        {Array.from({ length: 160 }, (_, i) => (
          <circle
            key={i}
            cx={random() * 900}
            cy={random() * 405}
            r={random() * 1.65}
            fill="white"
            opacity={random() * 0.85}
          />
        ))}
        <circle cx="535" cy="497" r="340" fill="url(#glow)" />
        <circle cx="535" cy="497" r="101" fill="#fff6d9" />
        <g stroke="#523880" strokeWidth="3" fill="none" strokeLinecap="round">
          {[
            [286, 344, 1],
            [335, 327, 0.7],
            [380, 354, 0.55],
            [245, 317, 0.6],
            [300, 385, 0.45],
          ].map(([x, y, s]) => (
            <path
              key={x}
              transform={`translate(${x} ${y}) scale(${s})`}
              d="M-16 -7Q-4 -6 0 2Q5 -5 16 -4"
            />
          ))}
        </g>
        {ridge(
          [
            534, 510, 538, 506, 548, 566, 544, 524, 558, 521, 504, 459, 505,
            487, 450,
          ],
          "#db99d6",
          4,
        )}
        {ridge(
          [430, 454, 514, 536, 583, 601, 591, 626, 602, 558, 540, 510, 542],
          "#b17bdf",
          4,
        )}
        {ridge(
          [549, 523, 564, 570, 623, 636, 648, 610, 589, 568, 530, 486, 453],
          "#8557ca",
          3,
          9,
        )}
        {ridge(
          [485, 542, 571, 634, 674, 691, 694, 706, 666, 609, 581],
          "#6441bd",
          3,
          14,
        )}
        <path fill="url(#lake)" d="M0 684H900V1200H0Z" />
        {Array.from({ length: 105 }, (_, i) => (
          <rect
            key={i}
            x={random() * 900}
            y={685 + random() * 230}
            width={random() * 70}
            height={random() * 2}
            fill="#fff5db"
            opacity=".4"
          />
        ))}
        {ridge(
          [728, 775, 795, 823, 899, 929, 963, 1035, 1062, 1100],
          "#46289a",
          1.8,
          25,
        )}
        {ridge(
          [1030, 993, 947, 896, 871, 832, 786, 762, 717, 664, 592, 545],
          "#382184",
          2.4,
          38,
        )}
        {ridge(
          [675, 755, 855, 886, 922, 956, 963, 1020, 1071, 1054, 1010],
          "#281664",
          3,
          60,
        )}
        {ridge(
          [789, 863, 922, 952, 999, 1031, 1019, 992, 943, 875, 735],
          "#190f49",
          2,
          90,
        )}
        <path filter="url(#grain)" opacity=".24" d="M0 0H900V1200H0Z" />
      </svg>
      <div className="slogan">
        Design visually.
        <br />
        Manage conversationally.
        <br />
        Publish globally.
      </div>
    </aside>
  );
});
