// Our own skull: a cracked grin with one gold tooth, under a braided tricorn. And the cutlass behind it.
// Drawn round 0,0, about 200 wide, with the chin at y = 148 and the hat's crown at y = -172.
const both = (s) => `${s}<g transform="scale(-1 1)">${s}</g>`;
const INK = '#1a0c0a';

export function skull() {
  const teeth = [];
  // Upper and lower rows, larger in the middle, following the curve of the jaw.
  [-3, -2, -1, 0, 1, 2].forEach((i) => {
    const c = i + 0.5, x = c * 15.5 - Math.sign(c) * c * c * 0.55, w = 14.6 - Math.abs(c) * 1.5, y = 80 - c * c * 1.5, h = 25 - Math.abs(c) * 2.4, gold = i === 1;
    teeth.push(`<path d="M${x - w / 2} ${y} C${x - w / 2 + 1} ${y - 5} ${x + w / 2 - 1} ${y - 5} ${x + w / 2} ${y} L${x + w / 2 - 0.8} ${y + h - 4} C${x + w / 2 - 2} ${y + h + 1} ${x - w / 2 + 2} ${y + h + 1} ${x - w / 2 + 0.8} ${y + h - 4}Z" fill="${gold ? '#f2b233' : '#f1e3bd'}" stroke="${INK}" stroke-width="2.4"/>`);
    if (gold) teeth.push(`<path d="M${x - 3} ${y + 2} L${x - 3.4} ${y + 13}" stroke="#fff3bf" stroke-width="3" stroke-linecap="round"/>`);
    if (i === -2) return; // One is missing.
    const lw = w - 1.2, ly = 111 - c * c * 1.9, lh = 17 - Math.abs(c) * 1.6;
    teeth.push(`<path d="M${x - lw / 2 + 1} ${ly} C${x - lw / 2 + 2} ${ly - 3} ${x + lw / 2 - 2} ${ly - 3} ${x + lw / 2 - 1} ${ly} L${x + lw / 2} ${ly + lh} L${x - lw / 2} ${ly + lh}Z" fill="#dcc794" stroke="${INK}" stroke-width="2.4"/>`);
  });
  return `
  <path d="M-73 60 C-78 96 -62 132 -38 146 C-20 155 20 155 38 146 C62 132 78 96 73 60 L52 70 C50 92 34 108 0 110 C-34 108 -50 92 -52 70Z" fill="#cdb27b" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>
  <path d="M-34 138 C-16 148 16 148 34 138 C24 128 12 132 0 137 C-12 132 -24 128 -34 138Z" fill="#a5834f"/>
  <path d="M0 -128 C64 -128 101 -88 101 -36 C101 -10 96 6 89 20 C93 34 92 50 78 59 C68 65 62 70 59 82 C54 92 28 96 0 96 C-28 96 -54 92 -59 82 C-62 70 -68 65 -78 59 C-92 50 -93 34 -89 20 C-96 6 -101 -10 -101 -36 C-101 -88 -64 -128 0 -128Z" fill="#ecd9a8" stroke="${INK}" stroke-width="6"/>
  <path d="M56 -100 C84 -84 98 -60 98 -34 C98 -10 93 4 86 19 C90 34 88 48 75 56 C65 62 59 68 56 81 C44 90 24 93 8 93 C30 84 46 74 50 58 C74 46 84 28 82 -4 C82 -40 76 -72 56 -100Z" fill="#c9a86c"/>
  ${both(`<path d="M88 24 C78 36 62 42 46 42 C54 50 62 54 74 54 C86 48 90 36 88 24Z" fill="#b98f52"/><path d="M84 22 C74 34 58 38 44 38" fill="none" stroke="#fff4d2" stroke-width="4" stroke-linecap="round"/>`)}
  <path d="M-52 74 C-30 68 30 68 52 74 C52 96 38 118 0 122 C-38 118 -52 96 -52 74Z" fill="${INK}"/>
  ${teeth.join('')}
  ${both(`<path d="M13 8 C13 -8 34 -26 56 -30 C74 -30 80 -8 74 12 C68 32 36 36 23 27 C16 22 13 16 13 8Z" fill="${INK}"/><path d="M8 -2 C22 -20 44 -36 72 -38 C82 -36 86 -26 84 -14 C78 -28 66 -32 54 -29 C36 -25 20 -12 13 6Z" fill="#fff0c8"/><path d="M26 25 C40 33 62 30 71 14 C68 28 50 36 34 32Z" fill="#8a5a2c"/><path d="M4 34 C14 38 22 54 17 62 C11 68 5 62 3 55Z" fill="${INK}"/>`)}
  <circle cx="46" cy="0" r="5.5" fill="#ff9a3c"/><circle cx="-46" cy="0" r="5.5" fill="#ff9a3c"/>
  <path d="M-30 -52 L-38 -36 L-27 -26 L-36 -8" fill="none" stroke="#4a2814" stroke-width="4" stroke-linejoin="bevel"/><path d="M-38 -36 L-50 -31" stroke="#4a2814" stroke-width="3"/>
  <path d="M-98 -60 C-60 -34 60 -34 98 -60 L98 -44 C60 -22 -60 -22 -98 -44Z" fill="#3a1d0c" opacity=".55"/>
  <path d="M-80 -76 C-82 -150 -46 -174 0 -174 C46 -174 82 -150 80 -76Z" fill="#143a44" stroke="${INK}" stroke-width="6"/>
  <path d="M-170 -118 C-138 -104 -108 -62 -62 -50 C-30 -42 30 -42 62 -50 C108 -62 138 -104 170 -118 C160 -142 126 -146 98 -142 C60 -138 26 -128 0 -106 C-26 -128 -60 -138 -98 -142 C-126 -146 -160 -142 -170 -118Z" fill="#1b4f5a" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>
  <path d="M-154 -122 C-126 -106 -104 -72 -62 -59 C-30 -51 30 -51 62 -59 C104 -72 126 -106 154 -122 C118 -112 98 -82 58 -72 C26 -64 -26 -64 -58 -72 C-98 -82 -118 -112 -154 -122Z" fill="#0f3540"/>
  <path d="M-160 -122 C-144 -134 -122 -136 -98 -133 C-58 -128 -26 -118 0 -95 C26 -118 58 -128 98 -133 C122 -136 144 -134 160 -122" fill="none" stroke="#8c5a16" stroke-width="10"/>
  <path d="M-160 -123 C-144 -135 -122 -137 -98 -134 C-58 -129 -26 -119 0 -96 C26 -119 58 -129 98 -134 C122 -137 144 -135 160 -123" fill="none" stroke="#f2bd4b" stroke-width="5.5"/>
  <g transform="translate(-66 -98)"><circle r="19" fill="#e0a02c" stroke="${INK}" stroke-width="4.5"/><circle r="12.5" fill="none" stroke="#8c5a16" stroke-width="2.5"/><path d="M0 -11 L3 -3 L11 0 L3 3 L0 11 L-3 3 L-11 0 L-3 -3Z" fill="#fff0b4"/></g>`;
}

/** Point up, hand guard down, balanced about the origin: 250 above it and 235 below. */
export function cutlass() {
  return `
  <path d="M-13 150 C-15 40 -16 -60 -22 -170 C-24 -205 -14 -236 6 -254 C22 -214 24 -190 21 -150 C14 -50 14 50 13 150Z" fill="#aeb9bd" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>
  <path d="M10 148 C11 40 12 -60 18 -152 C21 -190 18 -214 6 -248 C10 -200 6 -160 3 -100 C0 -20 0 60 0 148Z" fill="#eef2ea"/>
  <path d="M-8 148 C-10 40 -10 -60 -15 -168" fill="none" stroke="#5f6d74" stroke-width="4"/>
  <path d="M19 -96 l-7 5 l6 5 M16 -20 l-6 4 l5 5 M21 -160 l-8 3 l7 6" fill="#3b464b"/>
  <path d="M-9 152 L9 152 L8 214 L-8 214Z" fill="#5b2a17" stroke="${INK}" stroke-width="5"/>
  <path d="M-9 166 L9 160 M-9 180 L9 174 M-9 194 L9 188 M-9 208 L9 202" stroke="#e0a63f" stroke-width="3"/>
  <path d="M-34 142 C-18 134 20 134 36 146 C54 158 50 206 10 222 L6 212 C32 198 34 172 24 163 C10 156 -16 158 -30 160 C-40 158 -42 146 -34 142Z" fill="#d99a2f" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>
  <path d="M-30 148 C-14 141 18 142 32 152 C40 160 40 178 34 190" fill="none" stroke="#ffe08a" stroke-width="4" stroke-linecap="round"/>
  <circle cy="225" r="11" fill="#d99a2f" stroke="${INK}" stroke-width="5"/>`;
}
