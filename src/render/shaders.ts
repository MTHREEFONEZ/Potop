import { ARCH_SPRING, ARCH_TOP, CEILING, CORRIDOR, DOOR, FRAME, ROOM } from './geometry.ts'
import { SHADOW_BINS } from './lights.ts'
import { MAT, TEXELS } from './masonry.ts'
import { FACE } from './raycast.ts'

// Programy karty graficznej (GLSL). Mury dostają światło i kolor osobno w każdym
// pikselu, a na końcu wszystkie warstwy składają się w jeden obraz.

/** Układ tablicy z opisem sceny: jeden wiersz na płytkę i 32 płaszczyzny na wiersz. */
export const DATA = {
  width: 96,
  height: 112,
  /** Siatka pól wokół gracza: który numer płytki leży na danym polu. */
  gridSide: 21,
  tileRow: 5,
  maxTiles: 48,
  lights: 4,
  maxLights: 28,
  veils: 60,
  shades: 68,
  faceRow: 53,
  facesPerRow: 32,
} as const

export const MAX_HALOS = 16
/** Tyle odcieni ma każdy materiał. Przejścia między nimi robi rozprysk, a nie płynny gradient. */
export const RAMP_STEPS = 9
/** Tyle „pikseli muru" przypada na bok płytki: z bliska widać je jako grube kwadraty. */
const GRID = 56
/** Ziarno: najmniejszy kwadrat na murze i podłodze ma tyle pikseli. Drobniejsze męczy oczy. */
const GRAIN = 2.4
/** Największy kwadrat, w pikselach: kto podejdzie do samego muru, zobaczy cegły, a nie same plamy. */
const LUMP = 9
/** Bok drobiny dymu i poświaty, w pikselach. */
const DROPLET = 3

const real = (v: number): string => (Number.isInteger(v) ? `${v}.0` : `${v}`)
const constants = (name: string, values: Record<string, number>): string =>
  Object.entries(values)
    .map(([key, value]) => `const int ${name}_${key.toUpperCase()} = ${value};`)
    .join('\n')

const HEAD = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
`

/** Jeden trójkąt na cały ekran. */
export const COVER_VERTEX = `${HEAD}
void main() {
  vec2 at = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  gl_Position = vec4(at, 0.0, 1.0);
}`

const SMOKE = `
uniform sampler2D uSmoke;
float smoke(vec2 at) { return textureLod(uSmoke, at / 128.0, 0.0).r; }
uint bitsOf(ivec2 at) {
  uint h = uint(at.x) * 0x9e3779b1u + uint(at.y) * 0x5f356495u;
  h ^= h >> 15; h *= 0x2c1b3c6du; h ^= h >> 12; h *= 0x297a2d39u; h ^= h >> 15;
  return h;
}
vec4 noiseOf(ivec2 at) {
  uint h = bitsOf(at);
  return vec4(uvec4(h, h >> 8, h >> 16, h >> 24) & 255u) / 255.0;
}
`

export const WORLD_FRAGMENT = `${HEAD}
uniform sampler2D uSurface;
uniform sampler2D uData;
uniform sampler2D uShadows;
uniform sampler2D uWallRelief;
uniform sampler2D uWallMats;
uniform sampler2D uFloorRelief;
uniform sampler2D uFloorMats;
uniform sampler2D uRamps;
uniform vec4 uEye;     // x, y, wysokość, ogniskowa
uniform vec4 uLook;    // kierunek patrzenia, środek ekranu, horyzont
uniform vec2 uCorner;  // lewy górny róg widoku
uniform vec2 uGrid;    // pierwsze pole siatki płytek
uniform vec4 uMood;    // czas, strach, blask kręgu, wzrok nawykły do ciemności
uniform vec4 uHalos[${MAX_HALOS}];
uniform int uHaloCount;
uniform float uFlood;  // 0–1: rzeka krwi, gdy po lochu krąży Zeber
out vec4 color;
${SMOKE}
${constants('MAT', MAT)}
${constants('FACE', FACE)}
const float TEXELS = ${real(TEXELS)};
const float DOOR = ${real(DOOR)};
const float SPRING = ${real(ARCH_SPRING)};
const float RISE = ${real(ARCH_TOP - ARCH_SPRING)};
const float ROOM = ${real(ROOM)};
const float CORRIDOR = ${real(CORRIDOR)};
const float FRAME = ${real(FRAME)};
const float AURA_REACH = 0.4;
const float MID_LIGHT = 0.95;
const float GRID = ${real(GRID)};
const float GRAIN = ${real(GRAIN)};
const float LUMP = ${real(LUMP)};

float time, dread;

/** Ile kwadratów mieści się na boku płytki, gdy jeden piksel obejmuje 'reach' tego boku. */
float cellsFor(float reach) {
  float size = GRID * reach;
  return GRID * exp2(max(0.0, ceil(-log2(LUMP * size))) - max(0.0, ceil(log2(GRAIN * size))));
}
vec4 dataAt(int row, int column) { return texelFetch(uData, ivec2(column, row), 0); }
/** Kolor materiału; 'spray' (0–1) decyduje, czy piksel weźmie odcień jaśniejszy, czy ciemniejszy. */
vec3 ramp(int mat, float level, bool warm, float spray) {
  int tone = clamp(int(level * ${real(RAMP_STEPS)} + (spray - 0.5) * 0.85), 0, ${RAMP_STEPS - 1});
  return texelFetch(uRamps, ivec2(tone, mat * 2 + (warm ? 1 : 0)), 0).rgb;
}
/** Zaokrągla do jednego z kilku stopni, a resztę oddaje rozpryskowi. */
float steps(float value, float count, float spray) { return floor(value * count + spray) / count; }

// ---------- Światło ----------

struct Glow { float sum; float shine; float fire; };

float shadowOf(int row, vec2 away) {
  float far = length(away) - 0.012;
  float at = (atan(away.y, away.x) / 6.2831853 + 0.5) * ${real(SHADOW_BINS)} * 0.5;
  int bin = int(floor(at));
  float part = at - float(bin);
  float seen = 0.0;
  for (int i = -3; i <= 3; i++) {
    float wall = texelFetch(uShadows, ivec2(((bin + i) * 2) & ${SHADOW_BINS - 1}, row), 0).r;
    seen += step(far, wall) * (i == -3 ? 1.0 - part : i == 3 ? part : 1.0);
  }
  return seen / 6.0;
}

/** Zbiera światło w punkcie. 'flatway' to normalna muru, 'bumpy' – normalna z nierównościami. */
Glow gather(int row, vec3 at, vec3 flatway, vec3 bumpy, vec3 toEye) {
  vec4 info = dataAt(row, 1);
  Glow glow = Glow(info.x, 0.0, 0.0);
  int count = int(info.y);
  vec3 smoothed = normalize(bumpy);
  for (int i = 0; i < count; i++) {
    vec4 a = dataAt(row, ${DATA.lights} + i * 2);
    vec4 b = dataAt(row, ${DATA.lights} + i * 2 + 1);
    vec3 way = a.xyz - at;
    float d2 = dot(way, way);
    float reach = b.y * b.y;
    if (d2 >= reach) continue;
    float fade = 1.0 - d2 / reach;
    float power = a.w * fade * fade * b.x / (d2 + b.x);
    if (power < 0.003) continue;
    way *= inversesqrt(d2 + 1e-5);
    float facing = dot(bumpy, way) * 0.87 + 0.13;
    if (facing <= 0.0) continue;
    if (b.z >= 0.0) power *= shadowOf(int(b.z), at.xy + flatway.xy * 0.05 - a.xy);
    glow.sum += power * facing;
    glow.fire += power * facing * b.w;
    glow.shine += power * pow(max(0.0, dot(smoothed, normalize(way + toEye))), 26.0);
  }
  return glow;
}

// ---------- Kamień ----------

struct Skin { int mat; float shade; vec2 slope; float wet; };

/** Odległość punktu podłogi od najbliższego muru; 'exits' ma bit dla każdej strony z wyjściem. */
float wallGap(vec2 at, bool chamber, int exits) {
  float room = chamber ? ROOM : CORRIDOR;
  float front = chamber ? ROOM : FRAME;
  float gap = 1.0;
  for (int dir = 0; dir < 4; dir++) {
    float ahead = dir == 0 ? -at.y : dir == 1 ? at.x : dir == 2 ? at.y : -at.x;
    float side = abs(dir % 2 == 0 ? at.x : at.y);
    float beyond = max(0.0, side - room);
    if (((exits >> dir) & 1) == 0) {
      gap = min(gap, length(vec2(beyond, room - ahead)));
    } else if (ahead > front) {
      gap = min(gap, DOOR - side);
    } else {
      gap = min(gap, length(vec2(max(0.0, DOOR - side) + beyond, front - ahead)));
      if (!chamber) gap = min(gap, length(vec2(max(0.0, room - ahead), room - side)));
    }
  }
  return gap;
}

/** Ciosy wokół przejścia: wet < 0 oznacza, że punkt leży poza obramowaniem. */
Skin ringAt(float side, float h) {
  Skin none = Skin(MAT_STONE, 0.0, vec2(0.0), -1.0);
  vec2 inner;   // odległość od brzegów kamienia: od przejścia i od zewnątrz
  vec2 ends;    // odległość od spoin z sąsiednimi kamieniami
  vec2 out2;    // kierunek na zewnątrz łuku
  float tone;
  if (h <= SPRING) {
    float block = floor(h / 0.0775);
    float wide = 0.047 + mod(block, 2.0) * 0.026;
    float s = side - DOOR;
    if (s > wide) return none;
    inner = vec2(s, wide - s);
    float part = fract(h / 0.0775) * 0.0775;
    ends = vec2(part, 0.0775 - part);
    out2 = vec2(1.0, 0.0);
    tone = noiseOf(ivec2(int(block), 5)).x;
  } else {
    vec2 arm = vec2(side, h - SPRING);
    float r = length(arm);
    float s = r - DOOR;
    if (s > 0.068) return none;
    inner = vec2(s, 0.068 - s);
    float turn = atan(arm.y, arm.x) / 3.1415927 * 9.0;
    float part = fract(turn);
    ends = vec2(part, 1.0 - part) * 0.349 * r;
    out2 = arm / max(r, 0.001);
    tone = noiseOf(ivec2(int(floor(turn)), 9)).x;
  }
  vec2 along = vec2(-out2.y, out2.x);
  float rough = smoke(vec2(side, h) * 900.0) - 0.5;
  float edge = min(min(inner.x + 0.004, inner.y), min(ends.x, ends.y)) + rough * 0.004;
  Skin skin;
  skin.wet = 0.12;
  if (edge < 0.0035) {
    skin.mat = MAT_MORTAR;
    skin.shade = 0.3;
    skin.slope = vec2(0.0);
    return skin;
  }
  // Wyoblone krawędzie: kamień opada ku najbliższej spoinie.
  const float BEVEL = 0.013;
  skin.slope = out2 * (smoothstep(BEVEL, 0.0, inner.y) - smoothstep(BEVEL, 0.0, inner.x)) * 0.8
    + along * (smoothstep(BEVEL, 0.0, ends.y) - smoothstep(BEVEL, 0.0, ends.x)) * 0.8;
  skin.mat = tone > 0.45 ? MAT_STONE : MAT_SANDSTONE;
  skin.shade = 0.62 + tone * 0.34 + rough * 0.25;
  return skin;
}

// ---------- Gniazdo i krew ----------

/** Źdźbła rozrzuconego siana: jasność źdźbła w punkcie albo 0. 'thick' mówi, jak gęsto leżą. */
float strawAt(vec2 at, float thick) {
  if (thick <= 0.0) return 0.0;
  float best = 0.0;
  vec2 grid = at * 8.5;
  ivec2 home = ivec2(floor(grid));
  for (int i = 0; i < 9; i++) {
    ivec2 cell = home + ivec2(i % 3 - 1, i / 3 - 1);
    vec4 luck = noiseOf(cell + 3301);
    if (luck.x > thick) continue;
    vec2 d = grid - vec2(cell) - 0.5 - (luck.yz - 0.5) * 0.9;
    float turn = luck.w * 6.2831853;
    vec2 way = vec2(cos(turn), sin(turn));
    float along = dot(d, way);
    float off = abs(dot(d, vec2(-way.y, way.x)) + along * along * (luck.y - 0.5) * 0.5);
    if (abs(along) < 0.95 && off < 0.095) best = max(best, 1.0 + luck.z * 0.9);
  }
  return best;
}
/** Ptasie odchody na podłodze: biały rozbryzg z ciemnym środkiem. */
float lumpAt(vec2 at) {
  vec2 grid = at * 4.6;
  ivec2 home = ivec2(floor(grid));
  float best = 0.0;
  for (int i = 0; i < 9; i++) {
    ivec2 cell = home + ivec2(i % 3 - 1, i / 3 - 1);
    vec4 luck = noiseOf(cell + 911);
    if (luck.x > 0.3) continue;
    vec2 d = grid - vec2(cell) - 0.5 - (luck.yz - 0.5) * 0.8;
    float r = length(d) / (0.1 + luck.w * 0.17);
    float ragged = smoke(at * 210.0 + luck.x * 90.0) - 0.5;
    if (r + ragged * 0.9 < 1.0) best = max(best, r < 0.3 ? 0.5 : 1.5);
    else if (r < 2.3 && noiseOf(ivec2(floor(at * GRID)) + 77).y > 0.86) best = max(best, 1.2);
  }
  return best;
}
/** Zacieki na murze: 'grow' to długość strużek, a 'odds' – jak często się zdarzają. */
float streakAt(vec2 at, int seed, float odds, float grow) {
  float best = 0.0;
  float grid = at.x * 9.0;
  for (int i = -1; i <= 1; i++) {
    int cell = int(floor(grid)) + i;
    vec4 luck = noiseOf(ivec2(cell, seed));
    if (luck.x > odds) continue;
    float top = 0.28 + luck.y * 0.66;
    float size = (0.1 + luck.z * 0.34) * grow;
    float t = (top - at.y) / max(size, 0.001);
    if (t < -0.06 || t > 1.0) continue;
    float side = abs(grid - float(cell) - 0.5 - (luck.w - 0.5) * 0.6 + sin(at.y * 40.0 + luck.w * 9.0) * 0.05);
    float wide = t < 0.14 ? 0.3 : t > 0.93 ? 0.17 : 0.14 - t * 0.05;
    if (side < wide) best = max(best, 1.0 - t * 0.35);
  }
  return best;
}

// ---------- Mrok ----------

vec3 auraColor(float level, float spray) { return ramp(MAT_AURA, level / (level + 0.72), false, spray); }

/** Czarna gardziel przejścia, a przy ramie kłęby fioletowego dymu. */
vec3 veilAt(float side, float h, float seed, float grain) {
  // Za tym progiem droga jest znana: zwykła ciemność, a przy samej ziemi ciepły poblask.
  if (seed > 127.5) return ramp(MAT_STONE, 0.34 * smoothstep(0.24, 0.0, h + abs(side) * 0.5) * (0.6 + 0.4 * smoke(vec2(side * 70.0, h * 90.0 - time * 3.0))), true, grain);
  float r = h > SPRING ? length(vec2(side, h - SPRING)) : max(abs(side), (0.12 - h) * 1.1);
  float rim = clamp(r / DOOR, 0.0, 1.0);
  float swirl = smoke(vec2(side * 110.0 + sin(time * 0.7 + h * 9.0) * 9.0, h * 90.0 - time * 9.0)) * 0.6
    + smoke(vec2(side * 60.0 - time * 5.0, h * 50.0 + time * 4.0 + seed)) * 0.4;
  float level = max(0.0, swirl * (0.2 + rim * rim * 0.9) - 0.2) * (1.3 + dread * 0.7);
  // Pojedyncze jasne drobiny wirują w gęstym mroku.
  return auraColor(level + (grain > 0.965 ? 0.35 * swirl : 0.0), grain);
}

/** Aura wypełza z przejścia: gasi światło na murach i podłodze wokół niego. */
vec3 creep(vec3 base, int row, vec3 at, float grain) {
  int count = int(dataAt(row, 1).z);
  for (int i = 0; i < count; i++) {
    vec4 door = dataAt(row, ${DATA.veils} + i * 2);
    float seed = dataAt(row, ${DATA.veils} + i * 2 + 1).x;
    if (seed > 127.5) continue;
    vec2 d = at.xy - door.xy;
    float ahead = dot(d, door.zw);
    float side = d.y * door.z - d.x * door.w;
    float above = max(0.0, at.z - 0.2) * 0.9;
    float far = sqrt(ahead * ahead + side * side * 0.7225 + above * above) / AURA_REACH;
    if (far >= 1.0) continue;
    float flow = smoke(vec2(side * 95.0 + at.z * 60.0 + seed, ahead * 75.0 - time * 11.0));
    float thick = clamp((1.0 - far) * 2.3 - 0.3 - flow * 1.5 + dread * 0.3, 0.0, 1.0);
    // Każdy piksel jest albo murem, albo dymem – nic pomiędzy.
    if (thick * 1.35 > grain) base = auraColor(max(0.0, 0.62 - thick) * 0.55 + max(0.0, flow - 0.3) * 0.25, fract(grain * 7.0));
  }
  return base;
}

// ---------- Teleport ----------

/** Wir w ścianie. Uśpiony to ciemna, nieruchoma tafla, a obudzony kręci się i świeci. */
vec3 portalAt(float side, float h, float seed, bool awake, float grain) {
  vec2 d = vec2(side * 1.35, h - 0.245);
  float r = length(d) / 0.245;
  float spin = awake ? time * 0.42 : seed * 0.13;
  float curl = smoke(vec2(side, h) * 190.0 + spin * 26.0) - 0.5;
  float arm = fract(atan(d.y, d.x) / 6.2831853 * 3.0 + log(r + 0.12) * 1.15 + curl * 0.35 - spin);
  float level = pow(1.0 - abs(arm * 2.0 - 1.0), 1.4) * 0.62 + curl * 0.24;
  if (!awake) return ramp(MAT_RIFT, max(0.13, level * 0.34 + 0.1) * smoothstep(1.35, 0.5, r), false, grain);
  // Środek jest prawie biały, a z wiru odrywają się iskry.
  level += smoothstep(0.42, 0.0, r) * 0.6 + 0.16 + (grain > 0.97 ? 0.4 : 0.0);
  return ramp(MAT_RIFT, clamp(level, 0.0, 0.99), false, grain);
}

// ---------- Czerwony krąg na starcie ----------

/** Farba na podłodze: krycie; krąg ma podwójną obręcz i cztery znaki. */
float paintAt(vec2 d) {
  float r = length(d);
  if (r > 0.34) return 0.0;
  float worn = smoke(d * 420.0 + 40.0);
  float speck = smoke(d * 1500.0);
  float ring = smoothstep(0.016, 0.008, abs(r - 0.262)) + smoothstep(0.008, 0.004, abs(r - 0.222));
  vec2 f = abs(d.x) > abs(d.y) ? vec2(abs(d.x), d.y) : vec2(abs(d.y), d.x);
  // Cztery klinowe znaki skierowane do środka i płomień pośrodku.
  float wedge = step(0.1, f.x) * step(f.x, 0.2) * smoothstep(0.004, -0.004, abs(f.y) - (f.x - 0.1) * 0.32);
  float notch = smoothstep(0.007, 0.003, abs(f.y) - 0.002) * step(0.222, f.x) * step(f.x, 0.31);
  float heart = smoothstep(0.012, 0.004, abs(r - 0.05));
  float drops = r < 0.33 && speck > 0.86 ? 0.8 : 0.0;
  float fill = r < 0.262 ? 0.2 : 0.0;
  float line = clamp(ring + wedge + notch + heart, 0.0, 1.0) * smoothstep(0.2, 0.36, worn);
  return clamp(max(max(line, drops * smoothstep(0.5, 0.7, worn)), fill * smoothstep(0.3, 0.7, worn)), 0.0, 1.0);
}

void main() {
  time = uMood.x;
  dread = uMood.y;
  ivec2 pixel = ivec2(gl_FragCoord.xy);
  vec2 surface = texelFetch(uSurface, pixel.yx, 0).rg;
  float z = surface.r;
  int id = int(round(surface.g));
  color = vec4(0.0, 0.0, 0.0, 1.0);
  if (id == 0) return;

  vec2 screen = vec2(pixel) + uCorner + 0.5;
  float focal = uEye.w;
  vec2 right = vec2(-uLook.y, uLook.x);
  vec2 ray = uLook.xy + right * (screen.x - uLook.z) / focal;
  vec3 at = vec3(uEye.xy + ray * z, uEye.z + (uLook.w - screen.y) * z / focal);
  vec3 toEye = normalize(uEye.xyz - at);

  int row;
  Skin skin;
  vec3 normal;
  vec3 bumpy;
  vec4 grain;
  vec2 broad;             // miejsce na dużych plamach odcienia
  float cover = 1.0;      // kąty i okolice krawędzi są ciemniejsze
  float paint = 0.0;
  float reach = z / focal;

  if (id > 0) {
    int index = id - 1;
    int line = ${DATA.faceRow} + index / ${DATA.facesPerRow};
    int column = (index % ${DATA.facesPerRow}) * 3;
    vec4 ends = dataAt(line, column);
    vec4 kindOf = dataAt(line, column + 1);
    vec4 extra = dataAt(line, column + 2);
    int kind = int(kindOf.z);
    row = ${DATA.tileRow} + int(kindOf.w);
    normal = vec3(kindOf.xy, 0.0);
    vec2 span = ends.zw - ends.xy;
    float size = max(length(span), 1e-5);
    vec2 way = span / size;
    float along = dot(at.xy - ends.xy, way);
    // Wzór muru ma jeden początek dla całej płaszczyzny, więc obok przejścia i nad nim to ten sam mur.
    vec2 axis = vec2(-normal.y, normal.x);
    float place = extra.x + dot(at.xy, axis);
    // Mur składa się z kwadratów: światło, wzór i ziarno liczymy w środku każdego z nich.
    // Mają stałe miejsca w świecie, więc nie migoczą, a z daleka łączą się w większe.
    float cells = cellsFor(reach);
    vec2 snapped = (floor(vec2(place, at.z) * cells) + 0.5) / cells;
    at.xy += axis * (snapped.x - place);
    at.z = snapped.y;
    place = snapped.x;
    float middle = dot(at.xy - (ends.xy + ends.zw) * 0.5, axis);
    float vault = kind == FACE_JAMB ? SPRING : SPRING + RISE * sqrt(max(0.0, 1.0 - middle * middle / (DOOR * DOOR)));
    grain = noiseOf(ivec2(floor(vec2(place, at.z) * cells)));

    if (kind == FACE_SOFFIT || (kind >= FACE_JAMB && kind != FACE_ARCH && at.z > vault)) {
      // Spód sklepienia: widać go z ukosa, więc jest ciemny.
      normal = vec3(-uLook.xy, 0.0);
      skin = Skin(MAT_STONE, 0.42 + smoke(vec2(at.x + at.y, at.z) * 300.0) * 0.3, vec2(0.0), 0.0);
      bumpy = normal;
      broad = vec2(along, at.z);
    } else if (kind == FACE_VEIL) {
      color.rgb = veilAt(middle, at.z, extra.y, grain.x);
      return;
    } else if (kind == FACE_PORTAL && dataAt(row, 0).w >= 1.0) {
      color.rgb = portalAt(middle, at.z, extra.y, dataAt(row, 2).z > 0.5, grain.x);
      return;
    } else {
      // Odrobina paralaksy: wnęki i fugi naprawdę leżą głębiej.
      vec2 lean = vec2(dot(uEye.xy - at.xy, axis), uEye.z - at.z) / max(0.12, dot(uEye.xy - at.xy, normal.xy));
      vec2 spot = vec2(place, at.z);
      float lod = log2(TEXELS / cells);
      float deep = 1.0 - textureLod(uWallRelief, spot * vec2(0.125, 1.0), lod).a;
      spot -= clamp(lean, -1.6, 1.6) * (deep - 0.3) * 0.016;
      spot.y = clamp(spot.y, 0.002, 0.998);
      vec4 relief = textureLod(uWallRelief, spot * vec2(0.125, 1.0), lod);
      skin.mat = int(round(textureLod(uWallMats, vec2(spot.x * 0.125, clamp(spot.y, 0.002, 0.998)), round(lod)).r * 255.0));
      skin.shade = relief.b;
      skin.slope = (relief.rg - 0.502) * 2.6;
      skin.wet = 0.1 + smoothstep(0.55, 0.8, smoke(spot * vec2(26.0, 9.0) + 17.0)) * 0.7;
      broad = spot;

      float tall = dataAt(row, 0).z > 0.5 ? ${real(CEILING.chamber)} : ${real(CEILING.corridor)};
      float corner = kind == FACE_PLAIN ? min(along, size - along) : kind == FACE_FRONT ? along : 1.0;
      float edge = min(min(corner, at.z), kind == FACE_JAMB ? 1.0 : tall - at.z);
      float side = kind == FACE_ARCH ? abs(middle) : kind == FACE_FRONT ? DOOR + size - along : -1.0;
      bool ringed = false;
      if (side >= 0.0) {
        Skin ring = ringAt(side, at.z);
        ringed = ring.wet >= 0.0;
        if (ringed) {
          float turn = kind == FACE_FRONT ? -sign(dot(way, axis)) : sign(middle);
          skin = Skin(ring.mat, ring.shade * (0.86 + relief.b * 0.2), ring.slope * vec2(turn, 1.0) + skin.slope * 0.3, 0.14);
        }
        edge = min(edge, max(0.0, (at.z <= SPRING ? side - DOOR : length(vec2(side, at.z - SPRING)) - DOOR) - (ringed ? 0.0 : 0.068)));
      } else if (kind == FACE_JAMB) {
        edge = min(edge, along);
      }
      // Mech wrasta przede wszystkim w krawędzie: przy podłodze, w kątach i wokół łuków.
      float tuft = smoke(spot * 150.0);
      float patches = smoke(spot * 70.0 + extra.x);
      float mossy = smoothstep(0.075, 0.0, edge) * 0.62 + patches * 0.55 + tuft * 0.42 - (ringed ? 0.06 : 0.0);
      if (mossy > 0.98 && skin.mat != MAT_HOLE) {
        skin.mat = MAT_MOSS;
        skin.shade = 0.34 + tuft * 0.8;
        skin.slope = vec2(smoke(spot * 150.0 + vec2(1.4, 0.0)) - tuft, smoke(spot * 150.0 + vec2(0.0, 1.4)) - tuft) * -3.4;
        skin.wet = 0.25;
      }
      if (skin.mat == MAT_MOSS && dread > 0.5 && smoke(vec2(spot.x * 60.0, at.z * 16.0 + time * 2.5)) > 1.25 - dread * 0.75 + grain.y * 0.1) {
        skin.mat = MAT_GORE;
        skin.wet = 0.8;
      }
      if (!ringed && skin.mat != MAT_HOLE) {
        // Mury gniazda: siano wciśnięte w szpary przy ziemi i strużki odchodów spod stropu.
        float straw = strawAt(spot + extra.x * 3.0, smoothstep(0.1, 0.0, at.z) * 0.5 + smoothstep(0.6, 0.8, patches) * 0.34);
        float dung = streakAt(spot, 41, 0.15, 0.8);
        if (straw > 0.0) { skin.mat = MAT_STRAW; skin.shade = straw; skin.slope = vec2(0.0); skin.wet = 0.0; }
        else if (dung > 0.0) { skin.mat = MAT_LIME; skin.shade = dung * 1.25; skin.slope *= 0.4; skin.wet = 0.25; }
      }
      if (uFlood > 0.0 && kind != FACE_RUBBLE) {
        // Krew cieknie po murach i zbiera się u ich podnóża.
        float foot = 0.05 * uFlood + (smoke(vec2(spot.x * 90.0, time * 2.0)) - 0.5) * 0.05;
        float blood = max(streakAt(spot, 97, 0.44 * uFlood, uFlood * 1.7), at.z < foot ? 1.0 : 0.0);
        if (blood > 0.0) {
          skin.mat = MAT_GORE;
          skin.shade = 0.62 + 0.38 * smoke(vec2(spot.x * 130.0, at.z * 34.0 + time * 9.0));
          skin.wet = 1.3;
        }
      }
      cover = (0.42 + 0.58 * smoothstep(0.0, 0.13, corner)) * (0.45 + 0.55 * smoothstep(0.0, 0.1, at.z)) * (0.62 + 0.38 * smoothstep(0.0, 0.12, tall - at.z));
      if (kind == FACE_JAMB) cover *= 0.85;
      if (kind == FACE_RUBBLE) { skin.mat = MAT_MORTAR; cover = 0.35; }
      bumpy = normal + vec3(axis * skin.slope.x, skin.slope.y) * 0.9;
    }
  } else {
    int code = -id - 1;
    int sort = code % 3;
    bool ground = sort == 0;
    int tile = code / 3;
    ivec2 cell = ivec2(floor(at.xy + 0.5) - uGrid);
    if (all(greaterThanEqual(cell, ivec2(0))) && all(lessThan(cell, ivec2(${DATA.gridSide})))) {
      int slot = cell.y * ${DATA.gridSide} + cell.x;
      int found = int(dataAt(slot / ${DATA.width}, slot % ${DATA.width}).x);
      if (found >= 0) tile = found;
    }
    row = ${DATA.tileRow} + tile;
    vec4 head = dataAt(row, 0);
    normal = vec3(0.0, 0.0, ground ? 1.0 : -1.0);

    // Podłoga ucieka w dal, więc piksel obejmuje na niej skrawek dłuższy niż szerszy: bierzemy średnią z obu.
    float cells = cellsFor(reach * sqrt(max(1.0, z / abs(uEye.z - at.z))));
    grain = noiseOf(ivec2(floor(at.xy * cells)) + 7919);
    at.xy = (floor(at.xy * cells) + 0.5) / cells;
    float lod = log2(TEXELS / cells);
    vec4 relief = textureLod(uFloorRelief, at.xy * 0.5, lod);
    skin.mat = int(round(textureLod(uFloorMats, at.xy * 0.5, round(lod)).r * 255.0));
    skin.shade = relief.b;
    skin.slope = (relief.rg - 0.502) * 2.2;
    skin.wet = 0.12 + smoothstep(0.5, 0.75, smoke(at.xy * 24.0)) * 0.55;
    broad = at.xy;

    bool chamber = head.z > 0.5;
    vec4 more = dataAt(row, 2);
    float gap = wallGap(at.xy - head.xy, chamber, int(more.y));
    cover = 0.38 + 0.62 * smoothstep(0.0, 0.1, gap);

    if (ground) {
      if (!chamber && skin.mat == MAT_WATER) skin.mat = MAT_EARTH;
      if (skin.mat == MAT_WATER) {
        // Zmarszczki na kałuży łamią odbicie płomieni.
        skin.slope = vec2(smoke(at.xy * 150.0 + time * 3.0), smoke(at.xy * 150.0 - time * 2.6 + 31.0)) * 0.24 - 0.12;
        skin.wet = 2.6;
      } else {
        float tuft = smoke(at.xy * 150.0);
        if (smoothstep(0.06, 0.0, gap) * 0.6 + smoke(at.xy * 60.0) * 0.55 + tuft * 0.42 > 0.98) {
          skin.mat = MAT_MOSS;
          skin.shade = 0.38 + tuft * 0.75;
          skin.wet = 0.2;
        }
      }
      if (skin.mat != MAT_WATER) {
        float heap = smoke(at.xy * 17.0 + 53.0);
        float straw = strawAt(at.xy, clamp((heap - 0.42) * 2.4, 0.0, 0.7) + smoothstep(0.1, 0.0, gap) * 0.24);
        float dung = lumpAt(at.xy);
        if (straw > 0.0) { skin.mat = MAT_STRAW; skin.shade = straw; skin.slope = vec2(0.0); skin.wet = 0.0; }
        else if (dung > 0.0) { skin.mat = MAT_LIME; skin.shade = dung; skin.slope *= 0.3; skin.wet = 0.3; }
      }
      if (uFlood > 0.0) {
        // Rzeka krwi: płynie środkiem i liże mury, a z nurtu wystają tylko najwyższe kamienie.
        float isle = smoke(at.xy * 46.0 + 11.0) * 0.72 + smoke(at.xy * 130.0) * 0.28;
        float deep = uFlood * 1.02 - isle - smoothstep(0.07, 0.0, gap) * 0.06 - (1.0 - uFlood) * length(at.xy - head.xy) * 0.9;
        if (deep > 0.0) {
          vec2 flow = at.xy * vec2(70.0, 120.0) + vec2(sin(at.y * 9.0 + time * 0.3) * 6.0, -time * 7.0);
          float crest = smoke(flow);
          skin.mat = MAT_GORE;
          skin.slope = vec2(crest - smoke(flow + vec2(2.0, 0.0)), crest - smoke(flow + vec2(0.0, 2.0))) * 2.2;
          skin.shade = 0.5 + crest * 0.62 + (crest > 0.66 ? 0.35 : 0.0) + (deep < 0.05 ? 0.3 : 0.0);
          skin.wet = 1.9;
        }
      }
      int shades = int(dataAt(row, 1).w);
      for (int i = 0; i < shades; i++) {
        vec4 spot = dataAt(row, ${DATA.shades} + i);
        cover *= 0.14 + 0.86 * smoothstep(0.1, 1.0, length(at.xy - spot.xy) / spot.z);
      }
      if (more.x > 0.5) paint = paintAt(at.xy - head.xy);
    } else {
      skin.mat = skin.mat == MAT_WATER || skin.mat == MAT_EARTH || skin.mat == MAT_MORTAR ? MAT_MORTAR : skin.mat == MAT_MOSS ? MAT_MOSS : MAT_STONE;
      skin.shade *= 0.72;
      skin.wet = 0.1;
    }
    bumpy = normal + vec3(skin.slope * 0.8, 0.0);
  }

  // Płytka, która dopiero wyłania się z ciemności.
  float reveal = dataAt(row, 0).w;
  float murk = 0.0;
  if (reveal < 1.0) {
    float front = mix(grain.x, smoke(broad * 120.0), 0.62);
    murk = 1.0 - smoothstep(front, front + 0.12, reveal * 1.12);
  }

  Glow glow = gather(row, at, normal, bumpy, toEye);
  bool warm = smoke(broad * 34.0 + 9.0) + (grain.y - 0.5) * 0.06 > 0.5;
  float light = glow.sum * skin.shade * cover;
  float level = light / (light + MID_LIGHT);
  vec3 base = ramp(skin.mat, level, warm, grain.x);
  if (paint > grain.w) {
    base = ramp(MAT_PAINT, level, warm, grain.x);
    // Gdy świeca zgasła, krąg żarzy się i wzywa z powrotem.
    float pulse = uMood.z * (0.72 + 0.28 * sin(time * 2.6 - length(at.xy - dataAt(row, 0).xy) * 22.0));
    base += vec3(1.0, 0.2, 0.08) * steps(pulse * paint * 0.7, 6.0, grain.y);
  }
  // Mokry kamień i woda odbijają płomienie.
  float shine = glow.shine * skin.wet * cover;
  base += vec3(1.0, 0.72, 0.4) * steps(shine / (shine + 1.1), 4.0, grain.z * 0.7) * 0.55;
  // Ogień ociepla to, co oświetla, a teleport barwi na morsko.
  base *= mix(vec3(1.0), vec3(1.14, 0.97, 0.78), steps(clamp(glow.fire * 0.9, 0.0, 1.0), 3.0, grain.y));
  if (glow.fire < 0.0) base *= mix(vec3(1.0), vec3(0.4, 1.16, 1.02), steps(clamp(glow.fire * -2.2, 0.0, 1.0), 3.0, grain.y));
  // Bez świecy wzrok nawyka do mroku i łowi blade zarysy tuż przed graczem.
  if (uMood.w > 0.0) {
    float seen = uMood.w * max(0.15, dot(normalize(bumpy), toEye)) * skin.shade * cover / (1.0 + z * z * 2.2);
    base += vec3(0.15, 0.19, 0.36) * steps(seen, 8.0, grain.x);
  }

  // Krew ledwo się żarzy, więc rzekę widać nawet w zupełnym mroku.
  if (skin.mat == MAT_GORE && uFlood > 0.0) base += vec3(0.085, 0.006, 0.012) * uFlood * steps(skin.shade / (1.0 + z * 0.8), 5.0, grain.y);
  base = creep(base, row, at, grain.x);
  if (murk > grain.z) base = auraColor(max(0.0, smoke(screen * 0.8 - vec2(0.0, time * 14.0)) - 0.35) * 0.8, grain.x);

  // Poświata wokół płomieni: rozpylone drobiny, im dalej, tym rzadsze.
  float air = noiseOf((pixel + ivec2(uCorner)) / ${DROPLET}).x;
  for (int i = 0; i < uHaloCount; i++) {
    vec4 halo = uHalos[i];
    float k = 1.0 - length(screen - halo.xy) / halo.z;
    if (k > 0.0) base += (halo.w < 0.0 ? vec3(0.1, 0.62, 0.5) : vec3(1.0, 0.46, 0.14)) * steps(abs(halo.w) * k * k * k, 9.0, air);
  }
  color.rgb = base;
}`

/** Kłęby aury: przejrzyste kwadraty, które chowają się za murami. */
export const PUFF_VERTEX = `${HEAD}
layout(location = 0) in vec4 aPlace;  // środek, promień, odległość
layout(location = 1) in vec2 aBody;   // gęstość, przesunięcie wzoru
uniform vec2 uCorner;
uniform vec2 uSize;
flat out vec4 vPlace;
flat out vec2 vBody;
void main() {
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  vec2 at = (aPlace.xy + corner * aPlace.z - uCorner) / uSize * 2.0 - 1.0;
  vPlace = aPlace;
  vBody = aBody;
  gl_Position = vec4(at, 0.0, 1.0);
}`

export const PUFF_FRAGMENT = `${HEAD}
uniform sampler2D uSurface;
uniform vec2 uCorner;
uniform float uBlack;
flat in vec4 vPlace;
flat in vec2 vBody;
out vec4 color;
${SMOKE}
void main() {
  ivec2 pixel = ivec2(gl_FragCoord.xy);
  if (texelFetch(uSurface, pixel.yx, 0).r < vPlace.w) discard;
  vec2 d = (vec2(pixel) + uCorner + 0.5 - vPlace.xy) / vPlace.z;
  float far = length(d * vec2(1.0, 1.15));
  if (far >= 1.0) discard;
  float curl = smoke(d * 34.0 + vec2(vBody.y, -vBody.y * 1.7));
  float cloud = vBody.x * (1.0 - far * far) * 1.5 - curl * 0.7;
  // Dym z puszki: piksel jest albo go nie ma, a na brzegu zostają pojedyncze drobiny.
  vec4 grain = noiseOf(pixel / ${DROPLET} + ivec2(int(vBody.y) * 17, int(vPlace.w * 97.0)));
  if (cloud * 2.6 + 0.12 < grain.x) discard;
  // Kłąb jest bryłą: wierzch łapie resztkę światła, spód ginie w czerni, a w środku kotłują się zwoje.
  float roll = smoke(d * 21.0 + vec2(-vBody.y * 1.3, vBody.y * 0.9));
  float tone = roll * 0.75 + curl * 0.35 - 0.3 - d.y * 0.3 - d.x * 0.1 + (grain.y - 0.5) * 0.3;
  color = vec4(tone > 0.62 ? vec3(0.44, 0.25, 0.52) : tone > 0.44 ? vec3(0.26, 0.13, 0.35) : tone > 0.26 ? vec3(0.13, 0.065, 0.19) : tone > 0.12 ? vec3(0.055, 0.028, 0.085) : vec3(0.012, 0.006, 0.02), 1.0);
  // Przy Zeberze dym jest czarny jak sadza, a na zwojach odbija się tylko krew.
  if (uBlack > grain.z) color.rgb = tone > 0.66 ? vec3(0.17, 0.03, 0.045) : tone > 0.5 ? vec3(0.075, 0.05, 0.06) : tone > 0.3 ? vec3(0.032, 0.026, 0.034) : vec3(0.006, 0.004, 0.008);
}`

/** Składa warstwy: mury, obiekty, dłonie; dodaje przechył, falowanie i strach. */
export const PRESENT_FRAGMENT = `${HEAD}
uniform sampler2D uWorld;
uniform sampler2D uObjects;
uniform sampler2D uFront;
uniform vec4 uFrame;   // szerokość i wysokość ekranu, lewy górny róg widoku
uniform vec2 uSize;    // rozmiar widoku
uniform vec4 uTurn;    // cosinus i sinus przechyłu, falowanie, czas
uniform vec4 uFog;     // strach, czerwień, fiolet, odsłonięcie obrazu
uniform float uGale;   // siła wiatru
uniform vec3 uLurk;    // skąd wlewa się mrok i jak mocno
uniform float uWarp;   // wir teleportu na całym ekranie
uniform float uPass;   // przejście między płytkami: do 1 ciemnieje, do 2 się rozjaśnia
uniform float uVisor;  // 0–1: maska spawacza na oczach, świat na zielono
uniform vec2 uDaze;   // rozmyty wzrok (0–1 razy wysokość ekranu) i powieki
out vec4 color;
${SMOKE}
/** Jeden z czterech kolorów mroku: im gęściej, tym czarniej. */
vec3 murk(float dark, float spray) {
  float rim = 1.0 - dark + (spray - 0.5) * 0.5;
  return rim > 0.92 ? vec3(0.35, 0.18, 0.44) : rim > 0.66 ? vec3(0.17, 0.08, 0.24) : rim > 0.42 ? vec3(0.07, 0.035, 0.11) : vec3(0.0);
}

/** Loch z postaciami w tym miejscu widoku. */
vec3 sceneAt(vec2 spot) {
  ivec2 at = ivec2(clamp(floor(spot), vec2(0.0), uSize - 1.0));
  vec4 object = texelFetch(uObjects, at, 0);
  return mix(texelFetch(uWorld, at, 0).rgb, object.rgb, object.a);
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, uFrame.y - gl_FragCoord.y);
  vec2 d = p - uFrame.xy * 0.5;
  float waves = uTurn.z;
  float time = uTurn.w;
  if (waves > 0.05) {
    d += vec2(
      waves * sin(p.y * 0.042 + time * 1.9) + waves * 0.5 * sin(p.y * 0.12 - time * 2.7),
      waves * 0.7 * sin(p.x * 0.03 + time * 1.3));
  }
  vec2 turned = vec2(d.x * uTurn.x + d.y * uTurn.y, d.y * uTurn.x - d.x * uTurn.y);
  vec2 spot = floor(uFrame.xy * 0.5 + turned) - uFrame.zw;
  vec3 c = sceneAt(spot);
  // Półprzytomny wzrok: obraz się rozmywa i dwoi, a drugi obraz powoli pływa.
  float haze = uDaze.x * 0.03;
  if (haze > 0.4) {
    vec2 twin = vec2(sin(time * 0.9), cos(time * 0.7) * 0.45) * haze * 1.5;
    vec3 sum = c;
    for (int i = 0; i < 16; i++) {
      float turn = float(i) * 2.4;
      sum += sceneAt(spot + vec2(cos(turn), sin(turn)) * sqrt((float(i) + 0.5) / 16.0) * haze + (i % 2 == 0 ? twin : -twin * 0.3));
    }
    c = sum / 17.0;
  }

  ivec2 pixel = ivec2(p);
  vec4 grain = noiseOf(pixel / ${DROPLET} + ivec2(int(time * 7.0) * 37, 0));
  vec2 q = (p - uFrame.xy * 0.5) / (uFrame.xy * 0.5);
  float rim = length(q * vec2(0.92, 0.95));

  // Kurz niesiony wiatrem.
  if (uGale > 0.0) {
    float dust = smoke(vec2(p.x * 0.09 - time * 95.0, p.y * 0.42 + sin(p.x * 0.012 + time) * 7.0));
    float veil = smoke(vec2(p.x * 0.05 - time * 44.0, p.y * 0.12));
    float thick = smoothstep(0.62, 1.0, dust) * 0.5 + smoothstep(0.35, 1.0, veil) * 0.3;
    // Drobiny lecą poziomo, więc każda jest krótką kreską.
    vec4 fleck = noiseOf(ivec2(int(floor((p.x - time * 420.0 * (0.7 + 0.3 * sin(p.y * 1.7))) / 7.0)), pixel.y));
    if (thick * uGale * (0.35 + dot(c, vec3(0.6))) > fleck.z) c = fleck.y > 0.6 ? vec3(0.42, 0.41, 0.49) : vec3(0.22, 0.21, 0.28);
  }

  // Strach zawęża pole widzenia: ciemność pełznie od brzegów.
  if (uFog.x > 0.0) {
    float curl = smoke(vec2(q.x * 46.0 + time * 2.0, q.y * 34.0 - time * 3.4)) - 0.5;
    float edge = mix(1.72, 0.66, uFog.x);
    float dark = smoothstep(edge, edge + 0.52, rim + curl * 0.5 + sin(time * 2.4) * 0.02 * uFog.x);
    if (dark > grain.x) c = murk(dark, grain.y);
  }
  // Coś się skrada: kłęby mroku wlewają się z jednej strony ekranu.
  if (uLurk.z > 0.0) {
    float curl = smoke(vec2(p.x * 0.34 - uLurk.x * time * 16.0, p.y * 0.34 - uLurk.y * time * 16.0)) - 0.5;
    float deep = dot(q, uLurk.xy) - 1.0 + uLurk.z * 0.8 + curl * 0.9;
    if (deep * 2.2 > grain.w) c = murk(clamp(deep * 1.6, 0.0, 1.0), grain.y);
  }

  // Próg: czarny łuk rośnie, aż zakryje loch, a potem w drugim łuku widać już nową płytkę.
  if (uPass > 0.0) {
    vec2 a = vec2(q.x * uFrame.x / uFrame.y, q.y + 0.12);
    float round = a.y > 0.0 ? abs(a.x) : length(a);
    float curl = smoke(p * 0.34 + vec2(0.0, time * 6.0)) - 0.5;
    bool opens = uPass > 1.0;
    float t = opens ? uPass - 1.0 : uPass;
    float wide = 0.06 + pow(t, opens ? 1.0 : 1.25) * 2.75;
    float off = round + curl * 0.16 + (grain.x - 0.5) * 0.12 - wide;
    if (!opens && off < 0.0) c = murk(clamp(-off * 5.0, 0.0, 1.0), grain.y);
    if (opens && off > 0.0) {
      // Kamienie łuku, pod którym gracz właśnie przechodzi.
      float ring = off / (0.12 + wide * 0.34);
      float block = a.y > 0.0 ? floor(a.y / (0.1 + wide * 0.3)) + 40.0 : floor(atan(a.x, -a.y) * 3.2 + 20.0);
      float joint = a.y > 0.0 ? fract(a.y / (0.1 + wide * 0.3)) : fract(atan(a.x, -a.y) * 3.2 + 20.0);
      float tone = noiseOf(ivec2(int(block), a.x < 0.0 ? 3 : 9)).x * 0.5 + grain.y * 0.4 + 0.2 - ring * 0.55;
      c = ring > 1.0 || joint < 0.1 ? vec3(0.0) : tone > 0.62 ? vec3(0.3, 0.19, 0.17) : tone > 0.4 ? vec3(0.19, 0.115, 0.125) : tone > 0.18 ? vec3(0.1, 0.06, 0.085) : vec3(0.035, 0.02, 0.04);
    }
  }

  vec4 front = texelFetch(uFront, pixel, 0);
  c = mix(c, front.rgb, front.a);

  // Maska spawacza: przez szybkę widać wszystko, tylko że na zielono, a dookoła jest czarna stal.
  if (uVisor > 0.0) {
    float tone = dot(c, vec3(0.38, 0.5, 0.3));
    tone = pow(tone, 0.95) * 0.98 * (1.08 - rim * 0.34) + (grain.y - 0.5) * 0.09;
    // Ogień świeci przez szybkę swoim kolorem.
    float heat = smoothstep(0.42, 0.68, c.r - c.b) * smoothstep(0.7, 0.9, c.r) * 0.6;
    tone = floor(tone * 9.0 + grain.x * 0.9) / 9.0 * (pixel.y % 3 == 0 ? 0.86 : 1.0);
    vec3 green = tone < 0.5 ? mix(vec3(0.006, 0.035, 0.012), vec3(0.1, 0.5, 0.13), tone * 2.0) : mix(vec3(0.1, 0.5, 0.13), vec3(0.78, 1.0, 0.6), min(1.0, tone * 2.0 - 1.0));
    c = mix(c, green, smoothstep(0.35, 0.8, uVisor) * (1.0 - heat));
    vec2 pane = abs(vec2(q.x, q.y + (1.0 - uVisor) * 2.3)) - vec2(0.93, 0.86) + 0.16;
    float steel = length(max(pane, 0.0)) - 0.16;
    if (steel > 0.0) c = steel < 0.018 ? vec3(0.34, 0.38, 0.36) : steel < 0.03 ? vec3(0.02) : vec3(0.06, 0.065, 0.07) + (grain.w > 0.8 ? 0.03 : 0.0);
  }

  // Rozbryzgi na brzegach: krew po ciosie, fiolet w panice.
  float splash = smoke(q * vec2(40.0, 26.0) + 11.0) * 0.55 + smoke(q * vec2(150.0, 96.0)) * 0.3 + grain.x * 0.15;
  float red = smoothstep(1.0, 1.32, rim * rim * uFog.y + splash * min(1.0, uFog.y * 1.4));
  if (red > grain.z) c = rim + grain.y * 0.4 > 1.15 ? vec3(0.24, 0.03, 0.06) : vec3(0.56, 0.09, 0.12);
  c = mix(c, c * vec3(1.0, 0.42, 0.4), clamp(uFog.y, 0.0, 1.0) * 0.4);
  float violet = smoothstep(1.0, 1.4, rim * rim * uFog.z + splash * min(1.0, uFog.z * 1.4));
  if (violet > grain.w) c = murk(clamp(rim - 0.55, 0.0, 1.0), grain.y);

  // Teleport: wir wlewa się od brzegów i na chwilę zakrywa wszystko.
  if (uWarp > 0.0) {
    vec2 round = q * vec2(uFrame.x / uFrame.y, 1.0);
    float r = length(round);
    float curl = smoke(p * 0.32 + time * 9.0) - 0.5;
    if (uWarp * 2.7 - 1.45 + min(r, 1.3) * 0.8 + curl * 0.6 > grain.x) {
      float arm = fract(atan(round.y, round.x) / 6.2831853 * 3.0 + log(r + 0.1) * 1.1 + curl * 0.3 + time * 0.9);
      float tone = 1.0 - abs(arm * 2.0 - 1.0) + curl * 0.5 + (grain.y - 0.5) * 0.3 + smoothstep(0.5, 0.0, r) * 0.5;
      c = tone > 1.05 ? vec3(0.91, 1.0, 0.94) : tone > 0.85 ? vec3(0.53, 0.93, 0.75) : tone > 0.62 ? vec3(0.2, 0.74, 0.6)
        : tone > 0.4 ? vec3(0.09, 0.5, 0.43) : tone > 0.2 ? vec3(0.05, 0.3, 0.27) : vec3(0.02, 0.13, 0.12);
    }
  }

  // Ciężkie powieki, o poszarpanym brzegu.
  if (uDaze.y < 0.995) {
    float open = uDaze.y * 0.78 * sqrt(max(0.0, 1.0 - q.x * q.x * 0.52));
    if ((abs(q.y) * 0.5 - open) / 0.09 + 0.5 > grain.x) c = vec3(0.0);
  }

  // Początek tury: obraz wyłania się z czerni kłębami.
  if (uFog.w < 1.0) {
    if (smoke(p * 0.5) * 0.62 + grain.y * 0.38 > uFog.w * 1.02) c = vec3(0.0);
  }
  color = vec4(c, 1.0);
}`
