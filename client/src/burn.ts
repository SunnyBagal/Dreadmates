/**
 * The black flag over the title while the game gets ready. It burns away from the skull outwards: first the skull itself, so that for a
 * moment the sea is seen through it, and then the cloth around it. The flag is plain CSS until then, so it is there from the first moment.
 */
const LASTS = 3.2, GRID = 256;
/** How much of the drawing's side the field spans. Past it, distance simply grows on. */
const SPAN = 1.5;

const VERTEX = 'attribute vec2 a; void main() { gl_Position = vec4(a, 0., 1.); }';
const FRAGMENT = `precision highp float;
uniform vec2 size, mid; uniform float side, far, heat, time, wide; uniform sampler2D cloth, skull, field;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float rough(vec2 p) { return noise(p) * .5 + noise(p * 2.1) * .26 + noise(p * 4.5) * .15 + noise(p * 11.) * .09; }
void main() {
  vec2 at = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y), q = (at - mid) / side, c = (at - size * .5) / max(size.x, size.y * wide);
  vec2 f = q / ${SPAN.toFixed(1)}, held = clamp(f, -.5, .5);
  float mark = all(lessThan(abs(q), vec2(.5))) ? texture2D(skull, q + .5).a : 0.;
  float away = texture2D(field, held + .5).r * ${SPAN.toFixed(1)} + length(f - held) * ${SPAN.toFixed(1)};
  float left = away + rough(q * 5.) * .34 + (rough(q * 26.) - .5) * .05 - far;
  vec3 colour = mix(texture2D(cloth, vec2(c.x, c.y * wide) + .5).rgb, vec3(.984, .945, .863), mark);
  float flicker = .7 + .5 * noise(q * 9. + vec2(0., time * 5.));
  colour = mix(colour, vec3(1., .42, .09) * (.75 + .5 * flicker), mark * heat);
  colour *= mix(.05, 1., smoothstep(.006, .1, left));
  colour += vec3(1., .3, .05) * exp(-max(left, 0.) * 34.) * .55 * flicker * heat + vec3(1., .72, .3) * smoothstep(.013, .002, left) * (.6 + .7 * flicker);
  float there = smoothstep(0., .003, left);
  gl_FragColor = vec4(min(colour, 1.) * there, there);
}`;

/** How far every cell lies from the drawing, in sides of it: two sweeps, each taking the nearest of the neighbours already done. */
export function distances(inside: (i: number) => boolean, n: number): Float32Array {
  const d = new Float32Array(n * n).fill(1e6), near = (i: number, j: number, by: number): void => { if (d[j] + by < d[i]) d[i] = d[j] + by; };
  for (let i = 0; i < d.length; i++) if (inside(i)) d[i] = 0;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x; if (x) near(i, i - 1, 1); if (y) { near(i, i - n, 1); if (x) near(i, i - n - 1, Math.SQRT2); if (x < n - 1) near(i, i - n + 1, Math.SQRT2); } }
  for (let y = n - 1; y >= 0; y--) for (let x = n - 1; x >= 0; x--) { const i = y * n + x; if (x < n - 1) near(i, i + 1, 1); if (y < n - 1) { near(i, i + n, 1); if (x) near(i, i + n - 1, Math.SQRT2); if (x < n - 1) near(i, i + n + 1, Math.SQRT2); } }
  return d.map((v) => v / n);
}

const picture = async (src: string): Promise<HTMLImageElement> => { const i = new Image(); i.src = src; await i.decode(); return i; };

/** Burns the flag off. Resolves when it is gone; `open` is called once the sea shows. Without a graphics chip to spare, or for whoever asks for less movement, it only fades. */
export async function burn(flag: HTMLElement, open: () => void): Promise<void> {
  const canvas = document.createElement('canvas'), skull = flag.querySelector('img')!;
  try {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) throw new Error('calm');
    const gl = canvas.getContext('webgl', { antialias: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('no WebGL');
    const [cloth, mark] = await Promise.all([picture('/ui/cloth.webp'), picture(skull.src)]);
    const k = Math.min(devicePixelRatio, 1.5), box = skull.getBoundingClientRect();
    canvas.width = Math.round(innerWidth * k); canvas.height = Math.round(innerHeight * k);
    const sharp = Object.assign(document.createElement('canvas'), { width: 1024, height: 1024 }), small = Object.assign(document.createElement('canvas'), { width: GRID, height: GRID });
    sharp.getContext('2d')!.drawImage(mark, 0, 0, 1024, 1024);
    const g = small.getContext('2d', { willReadFrequently: true })!, w = GRID / SPAN;
    g.drawImage(sharp, (GRID - w) / 2, (GRID - w) / 2, w, w);
    const seen = g.getImageData(0, 0, GRID, GRID).data, far = distances((i) => seen[i * 4 + 3] > 120, GRID), bytes = new Uint8Array(far.length);
    far.forEach((v, i) => { bytes[i] = Math.min(255, v * 255); });

    const program = gl.createProgram()!;
    for (const [type, text] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) { const s = gl.createShader(type)!; gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(program, s); }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? 'shader');
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.bindAttribLocation(program, 0, 'a'); gl.vertexAttribPointer(gl.getAttribLocation(program, 'a'), 2, gl.FLOAT, false, 0, 0);
    const at = (n: string): WebGLUniformLocation | null => gl.getUniformLocation(program, n);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    ([['cloth', cloth], ['skull', sharp], ['field', undefined]] as const).forEach(([n, from], i) => {
      gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      if (from) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, from); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, GRID, GRID, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, bytes);
      for (const [p, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, p, v);
      gl.uniform1i(at(n), i);
    });
    gl.viewport(0, 0, canvas.width, canvas.height);
    const mid = [(box.left + box.width / 2) * k, (box.top + box.height / 2) * k], side = box.width * k;
    gl.uniform2f(at('size'), canvas.width, canvas.height); gl.uniform2f(at('mid'), mid[0], mid[1]); gl.uniform1f(at('side'), side); gl.uniform1f(at('wide'), cloth.width / cloth.height);
    // As far as the farthest corner, and the roughness on top.
    const end = Math.hypot(Math.max(mid[0], canvas.width - mid[0]), Math.max(mid[1], canvas.height - mid[1])) / side + 0.4, heat = at('heat'), time = at('time'), reach = at('far');
    const draw = (t: number): void => {
      const s = Math.max(0, t - 0.45) / (LASTS - 0.45);
      gl.uniform1f(heat, Math.min(1, t / 0.55)); gl.uniform1f(time, t); gl.uniform1f(reach, -0.01 + end * (0.3 * s + 0.7 * s ** 2.6));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    draw(0);
    flag.append(canvas); flag.classList.add('burning');
    await new Promise<void>((done) => {
      // Counted in drawn frames' time, none longer than a twentieth of a second, so a hitch slows the fire and does not skip it.
      let t = 0, last = performance.now(), told = false;
      const step = (now: number): void => {
        t += Math.min(0.05, Math.max(0, now - last) / 1000); last = now;
        if (!told && t > LASTS * 0.55) { told = true; open(); }
        if (t >= LASTS || !flag.offsetParent && getComputedStyle(flag).display === 'none') { if (!told) open(); return done(); }
        draw(t); requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  } catch (e) {
    if ((e as Error).message !== 'calm') console.warn('The flag only fades:', e);
    canvas.remove(); open(); flag.classList.add('fading');
    await new Promise((r) => { setTimeout(r, 700); });
  }
  flag.remove();
}
