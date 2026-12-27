// A very small WebGL2 renderer for /journey: coloured shapes, one texture for text, and a shader
// that knows how to draw windows, wet asphalt, TV static and the like. No library.

export const TURN = Math.PI / 180;

// ---------- Matrices (column by column, as WebGL wants them) ----------

export const mat = {
    identity: () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
    multiply(a, b) {
        const out = new Array(16);
        for (let c = 0; c < 4; c++) {
            for (let r = 0; r < 4; r++) {
                out[c * 4 + r] =
                    a[r] * b[c * 4] +
                    a[4 + r] * b[c * 4 + 1] +
                    a[8 + r] * b[c * 4 + 2] +
                    a[12 + r] * b[c * 4 + 3];
            }
        }
        return out;
    },
    move: (x, y, z) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1],
    scale: (x, y = x, z = x) => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1],
    turnX(degrees) {
        const [s, c] = [Math.sin(degrees * TURN), Math.cos(degrees * TURN)];
        return [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1];
    },
    turnY(degrees) {
        const [s, c] = [Math.sin(degrees * TURN), Math.cos(degrees * TURN)];
        return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1];
    },
    turnZ(degrees) {
        const [s, c] = [Math.sin(degrees * TURN), Math.cos(degrees * TURN)];
        return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    },
    // Apply several, the first one outermost
    chain: (...all) => all.reduce(mat.multiply),
};

const colours = new Map();
export function rgb(hex) {
    if (Array.isArray(hex)) return hex;
    if (!colours.has(hex)) {
        const n = parseInt(hex.slice(1), 16);
        colours.set(hex, [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]);
    }
    return colours.get(hex);
}

// How a surface is drawn. Keep in step with the fragment shader
export const LOOK = {
    plain: 0,
    windows: 1, // lit and dark windows on a wall
    picture: 2, // from the texture
    static: 3, // TV noise
    glow: 4, // soft light, added on top
    street: 5, // wet asphalt with lane markings
    blink: 6, // small status lights
    tiles: 7, // floor tiles
    boards: 8, // horizontal planks or shingles
};

// ---------- Shapes ----------

const FLOATS = 15; // position 3, normal 3, colour 3, uv 2, look, light, seed, alpha

export class Mesh {
    constructor() {
        this.data = [];
        this.matrix = mat.identity();
    }

    // Draw what "build" adds in its own space
    at(matrix, build) {
        const before = this.matrix;
        this.matrix = mat.multiply(before, matrix);
        build(this);
        this.matrix = before;
        return this;
    }

    // Flat shape from corners in anticlockwise order. Options: look, light (0 shaded, 1 glows),
    // seed, alpha, uv (one pair per corner)
    face(points, colour, { look = 0, light = 0, seed = 0, alpha = 1, uv } = {}, triangles) {
        const m = this.matrix;
        const [r, g, b] = rgb(colour);
        const world = points.map(([x, y, z]) => [
            m[0] * x + m[4] * y + m[8] * z + m[12],
            m[1] * x + m[5] * y + m[9] * z + m[13],
            m[2] * x + m[6] * y + m[10] * z + m[14],
        ]);
        // Normal that also works for corners that are not quite flat
        const n = [0, 0, 0];
        world.forEach((p, i) => {
            const q = world[(i + 1) % world.length];
            n[0] += (p[1] - q[1]) * (p[2] + q[2]);
            n[1] += (p[2] - q[2]) * (p[0] + q[0]);
            n[2] += (p[0] - q[0]) * (p[1] + q[1]);
        });
        const length = Math.hypot(...n) || 1;
        const order = triangles ?? points.slice(2).flatMap((_, i) => [0, i + 1, i + 2]);
        for (const i of order) {
            const [u, v] = uv?.[i] ?? [0, 0];
            this.data.push(...world[i], n[0] / length, n[1] / length, n[2] / length);
            this.data.push(r, g, b, u, v, look, light, seed, alpha);
        }
        return this;
    }

    // Upright rectangle facing +z, with its bottom centre at x, y, z. "cells" repeats the pattern
    panel([x, y, z], [w, h], colour, { cells = [1, 1], tile, ...options } = {}) {
        const [u0, v0, u1, v1] = tile ?? [0, 0, ...cells];
        const [a, b] = [x - w / 2, x + w / 2];
        const corners = [
            [a, y, z],
            [b, y, z],
            [b, y + h, z],
            [a, y + h, z],
        ];
        const uv = [
            [u0, v0],
            [u1, v0],
            [u1, v1],
            [u0, v1],
        ];
        return this.face(corners, colour, { uv, ...options });
    }

    // Solid block with its bottom centre at x, y, z. "sides" changes the options of the four walls,
    // where "cell" is the size of one repeat of the pattern
    box([x, y, z], [w, h, d], colour, options = {}, sides) {
        const wall = (matrix, width) =>
            this.at(matrix, () => {
                const { cell, ...rest } = sides ?? options;
                const cells = cell && [Math.round(width / cell[0]), Math.round(h / cell[1])];
                this.panel([0, 0, 0], [width, h], sides?.colour ?? colour, { cells, ...rest });
            });
        const middle = mat.move(x, y, z);
        wall(mat.chain(middle, mat.move(0, 0, d / 2)), w);
        wall(mat.chain(middle, mat.turnY(180), mat.move(0, 0, d / 2)), w);
        wall(mat.chain(middle, mat.turnY(90), mat.move(0, 0, w / 2)), d);
        wall(mat.chain(middle, mat.turnY(-90), mat.move(0, 0, w / 2)), d);
        const [a, b, c, e] = [x - w / 2, x + w / 2, z - d / 2, z + d / 2];
        const flat = height => [
            [a, height, e],
            [b, height, e],
            [b, height, c],
            [a, height, c],
        ];
        const { look, ...rest } = options;
        this.face(flat(y + h), colour, rest);
        this.face(flat(y).reverse(), colour, rest);
        return this;
    }

    // Turn what "build" adds inside out, so only its far side shows. A slightly bigger dark copy
    // drawn like this gives a shape a cartoon outline
    insideOut(build) {
        const start = this.data.length;
        build(this);
        for (let i = start; i < this.data.length; i += FLOATS * 3) {
            for (let k = 0; k < FLOATS; k++) {
                const swap = this.data[i + k];
                this.data[i + k] = this.data[i + FLOATS + k];
                this.data[i + FLOATS + k] = swap;
            }
        }
        return this;
    }

    // Give an outline in x and y real thickness, from z - depth to z. "holes" are outlines too
    extrude(shape, z, depth, colour, { holes = [], ...options } = {}) {
        const outer = wound(shape, 1);
        const inner = holes.map(hole => wound(hole, -1));
        const points = inner.reduce(bridge, outer);
        const triangles = triangulate(points);
        this.face(
            points.map(([x, y]) => [x, y, z]),
            colour,
            options,
            triangles
        );
        const back = triangles.flatMap((_, i) =>
            i % 3 ? [] : [triangles[i], triangles[i + 2], triangles[i + 1]]
        );
        this.face(
            points.map(([x, y]) => [x, y, z - depth]),
            colour,
            options,
            back
        );
        for (const loop of [outer, ...inner]) {
            loop.forEach(([x, y], i) => {
                const [p, q] = loop[(i + 1) % loop.length];
                this.face(
                    [
                        [x, y, z - depth],
                        [p, q, z - depth],
                        [p, q, z],
                        [x, y, z],
                    ],
                    colour,
                    options
                );
            });
        }
        return this;
    }

    disc(x, y, z, radius, depth, colour, options, squash = 1, turn = 0) {
        const shape = Array.from({ length: 40 }, (_, i) => {
            const angle = (i / 40) * Math.PI * 2;
            const [a, b] = [Math.cos(angle) * radius, Math.sin(angle) * radius * squash];
            const [s, c] = [Math.sin(turn * TURN), Math.cos(turn * TURN)];
            return [x + a * c - b * s, y + a * s + b * c];
        });
        return this.extrude(shape, z, depth, colour, options);
    }

    // Thick line through points of [x, y, width, colour, z]
    ribbon(points, depth, options = {}, closed = false) {
        const n = points.length;
        const pick = i => (closed ? points[(i + n) % n] : points[Math.min(n - 1, Math.max(0, i))]);
        const edges = points.map(([x, y, width, , z = 0], i) => {
            const [before, after] = [pick(i - 1), pick(i + 1)];
            const [dx, dy] = [after[0] - before[0], after[1] - before[1]];
            const length = Math.hypot(dx, dy) || 1;
            const [nx, ny] = [(-dy / length) * (width / 2), (dx / length) * (width / 2)];
            return { left: [x + nx, y + ny, z], right: [x - nx, y - ny, z] };
        });
        const deep = ([x, y, z]) => [x, y, z - depth];
        for (let i = 0; i < (closed ? n : n - 1); i++) {
            const [a, b] = [edges[i], edges[(i + 1) % n]];
            const colour = points[i][3];
            this.face([a.right, b.right, b.left, a.left], colour, options);
            this.face([deep(a.left), deep(b.left), deep(b.right), deep(a.right)], colour, options);
            this.face([a.left, b.left, deep(b.left), deep(a.left)], colour, options);
            this.face([b.right, a.right, deep(a.right), deep(b.right)], colour, options);
        }
        if (!closed) {
            const [a, b] = [edges[0], edges[n - 1]];
            this.face([a.right, a.left, deep(a.left), deep(a.right)], points[0][3], options);
            this.face([b.left, b.right, deep(b.right), deep(b.left)], points[n - 1][3], options);
        }
        return this;
    }
}

// The outline in the given direction: 1 anticlockwise, -1 clockwise
function wound(shape, direction) {
    const area = shape.reduce((sum, [x, y], i) => {
        const [p, q] = shape[(i + 1) % shape.length];
        return sum + x * q - p * y;
    }, 0);
    return area * direction < 0 ? [...shape].reverse() : shape;
}

// Move every edge of an outline outwards (or inwards, below 0)
export function grow(shape, amount) {
    const points = wound(shape, 1);
    const normal = (a, b) => {
        const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        return [(b[1] - a[1]) / length, (a[0] - b[0]) / length];
    };
    return points.map((point, i) => {
        const before = normal(points.at(i - 1), point);
        const after = normal(point, points[(i + 1) % points.length]);
        const reach = amount / Math.max(0.3, 1 + before[0] * after[0] + before[1] * after[1]);
        return [
            point[0] + (before[0] + after[0]) * reach,
            point[1] + (before[1] + after[1]) * reach,
        ];
    });
}

// Join a hole to the outline around it with a cut, which makes them one outline
function bridge(outer, hole) {
    const side = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    const same = (a, b) => a[0] === b[0] && a[1] === b[1];
    const crosses = (a, b, c, d) =>
        !same(a, c) &&
        !same(a, d) &&
        !same(b, c) &&
        !same(b, d) &&
        side(a, b, c) * side(a, b, d) <= 0 &&
        side(c, d, a) * side(c, d, b) <= 0;
    const free = (a, b) =>
        [outer, hole].every(
            loop => !loop.some((c, i) => crosses(a, b, c, loop[(i + 1) % loop.length]))
        );
    const cuts = outer.flatMap((a, i) =>
        hole.map((b, k) => ({ i, k, length: Math.hypot(a[0] - b[0], a[1] - b[1]) }))
    );
    cuts.sort((a, b) => a.length - b.length);
    const { i, k } = cuts.find(cut => free(outer[cut.i], hole[cut.k])) ?? cuts[0];
    return [...outer.slice(0, i + 1), ...hole.slice(k), ...hole.slice(0, k + 1), ...outer.slice(i)];
}

// Cut a simple outline (anticlockwise) into triangles by clipping its ears
function triangulate(points) {
    const left = points.map((_, i) => i);
    const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    const out = [];
    let guard = points.length * points.length;
    while (left.length > 3 && guard--) {
        const found = left.findIndex((_, i) => {
            const [ia, ib, ic] = [left.at(i - 1), left[i], left[(i + 1) % left.length]];
            const [a, b, c] = [points[ia], points[ib], points[ic]];
            if (cross(a, b, c) <= 0) return false;
            return !left.some(k => {
                if (k === ia || k === ib || k === ic) return false;
                const p = points[k];
                // A cut to a hole visits its two ends twice
                if ([a, b, c].some(([x, y]) => x === p[0] && y === p[1])) return false;
                return cross(a, b, p) >= 0 && cross(b, c, p) >= 0 && cross(c, a, p) >= 0;
            });
        });
        const i = Math.max(0, found);
        out.push(left.at(i - 1), left[i], left[(i + 1) % left.length]);
        left.splice(i, 1);
    }
    return [...out, ...left];
}

// ---------- One texture that holds all text and pictures ----------

export class Atlas {
    constructor(size = 2048) {
        this.canvas = document.createElement("canvas");
        this.canvas.width = this.canvas.height = this.size = size;
        this.pen = this.canvas.getContext("2d");
        this.x = this.y = this.row = 0;
    }

    // Reserve a tile, paint it, and return where it is
    tile(w, h, paint) {
        if (this.x + w + 4 > this.size) {
            this.x = 0;
            this.y += this.row + 4;
            this.row = 0;
        }
        const { pen, x, y, size } = this;
        pen.save();
        pen.translate(x + 2, y + 2);
        pen.beginPath();
        pen.rect(0, 0, w, h);
        pen.clip();
        paint(pen, w, h);
        pen.restore();
        this.x += w + 4;
        this.row = Math.max(this.row, h);
        const inset = 2.5;
        return [
            (x + inset) / size,
            1 - (y + h + 4 - inset) / size,
            (x + w + 4 - inset) / size,
            1 - (y + inset) / size,
        ];
    }

    // Text that fills the tile as well as it can
    text(string, w, h, colour, background, upright = false) {
        return this.tile(w, h, pen => {
            if (background) {
                pen.fillStyle = background;
                pen.fillRect(0, 0, w, h);
            }
            pen.fillStyle = colour;
            pen.textAlign = "center";
            pen.textBaseline = "middle";
            pen.translate(w / 2, h / 2);
            if (upright) pen.rotate(Math.PI / 2);
            const [long, short] = upright ? [h, w] : [w, h];
            const font = px => `900 ${px}px Inter, "Helvetica Neue", Arial, sans-serif`;
            pen.font = font(short * 0.68);
            const width = pen.measureText(string).width;
            pen.font = font(Math.min(short * 0.68, (short * 0.68 * long * 0.86) / width));
            pen.fillText(string, 0, short * 0.04);
        });
    }
}

// ---------- Shaders ----------

const VERTEX = `#version 300 es
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 colour;
layout(location=3) in vec2 uv;
layout(location=4) in vec4 extra; // look, light, seed, alpha
uniform mat4 view, model;
uniform float mirror;
uniform vec4 tile;
out vec3 vColour, vNormal, vWorld;
out vec2 vUv;
flat out vec4 vExtra;
out float vDistance;
void main() {
    vec4 world = model * vec4(position, 1.0);
    vWorld = world.xyz;
    world.y *= mirror;
    vNormal = mat3(model) * normal;
    vColour = colour;
    vUv = tile.z > 0.0 ? tile.xy + uv * tile.zw : uv;
    vExtra = extra;
    gl_Position = view * world;
    vDistance = gl_Position.w;
}`;

const FRAGMENT = `#version 300 es
precision highp float;
in vec3 vColour, vNormal, vWorld;
in vec2 vUv;
flat in vec4 vExtra;
in float vDistance;
uniform sampler2D atlas;
uniform float time, mirror, strength;
uniform float reveal; // how far from the camera the city has its colours; outlines beyond that
uniform vec4 fog; // colour, distance
out vec4 result;

float hash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
}
// 1 inside [low, high] of a repeating cell, with smoothed edges
float band(float x, float low, float high) {
    float edge = max(fwidth(x), 1e-4);
    float f = fract(x);
    float sharp = smoothstep(low - edge, low + edge, f) - smoothstep(high - edge, high + edge, f);
    return mix(sharp, high - low, clamp(edge * 2.5 - 0.6, 0.0, 1.0));
}
void main() {
    if (mirror < 0.0 && vWorld.y < 0.0) discard;
    int look = int(vExtra.x + 0.5);
    float light = vExtra.y, seed = vExtra.z, alpha = vExtra.w;
    vec3 n = normalize(vNormal);
    vec3 colour = vColour;
    float shade = 0.62 + 0.3 * n.z + 0.22 * n.y + 0.12 * abs(n.x);

    if (look == 1) {
        vec2 cell = floor(vUv);
        float pane = band(vUv.x, 0.2, 0.8) * band(vUv.y, 0.22, 0.78);
        float r = hash(cell + seed * 17.0);
        vec3 lit = mix(colour * 0.75, colour * 1.25, hash(cell * 1.7 + seed));
        lit = r > 0.93 ? vec3(1.0, 0.84, 0.52) : lit;
        float on = r > 0.3 ? 1.0 : 0.28;
        // Far away the pattern averages out instead of shimmering
        float blur = clamp(max(fwidth(vUv.x), fwidth(vUv.y)) * 2.0 - 0.4, 0.0, 1.0);
        lit = mix(lit * on, colour * 0.75, blur);
        colour = mix(vec3(0.055, 0.07, 0.125) * (0.6 + shade * 0.5), lit * (0.55 + 0.45 * shade), pane);
        light = 1.0;
    } else if (look == 2) {
        vec4 texel = texture(atlas, vUv);
        if (texel.a < 0.04) discard;
        colour = texel.rgb / max(texel.a, 0.01) * vColour;
        alpha *= texel.a;
    } else if (look == 3) {
        vec2 dot2 = floor(vUv * vec2(74.0, 58.0));
        float frame = floor(time * 14.0);
        colour = vec3(0.3 + 0.34 * hash(dot2 + frame * 7.3 + seed * 31.0)) * vec3(0.95, 1.0, 1.12);
        colour *= 0.9 + 0.1 * sin(vUv.y * 9.0 - time * 3.0);
    } else if (look == 4) {
        vec2 d = max(abs(vUv * 2.0 - 1.0) - vec2(0.45), 0.0) / 0.55;
        float g = clamp(1.0 - length(d), 0.0, 1.0);
        alpha *= g * g;
    } else if (look == 5) {
        float x = vWorld.x, z = vWorld.z;
        float grain = hash(floor(vWorld.xz / 3.0));
        colour = vec3(0.05, 0.058, 0.095) + grain * 0.012;
        float puddle = sin(x * 0.011 + 1.3) * sin(z * 0.007) + sin(x * 0.023 - z * 0.013) * 0.5;
        alpha = mix(0.86, 0.56, smoothstep(-0.1, 0.8, puddle));
        float px = max(fwidth(x), 0.5), pz = max(fwidth(z), 0.5);
        float dash = (1.0 - smoothstep(6.0 - px, 6.0 + px, abs(x))) * band(z / 400.0, 0.0, 0.45);
        float kerb = 1.0 - smoothstep(5.0 - px, 5.0 + px, abs(abs(x) - 425.0));
        colour = mix(colour, vec3(0.1, 0.11, 0.17), smoothstep(425.0 - px, 425.0 + px, abs(x)));
        colour = mix(colour, vec3(0.95, 0.4, 0.13), dash);
        colour = mix(colour, vec3(0.42, 0.39, 1.0), kerb);
        alpha = max(alpha, max(dash, kerb));
        light = 1.0;
    } else if (look == 6) {
        float beat = sin(time * (1.5 + fract(seed * 7.7) * 5.0) + seed * 40.0);
        colour *= beat > -0.35 ? 1.15 : 0.25;
        light = 1.0;
    } else if (look == 7) {
        colour *= mix(0.45, 1.0, band(vUv.x, 0.025, 0.975) * band(vUv.y, 0.025, 0.975));
        colour *= 0.92 + 0.16 * hash(floor(vUv));
    } else if (look == 8) {
        colour *= mix(0.68, 1.0, band(vUv.y, 0.1, 0.97));
        colour *= 0.95 + 0.1 * hash(vec2(floor(vUv.y), seed));
    }
    colour *= mix(shade, 1.0, light);
    float haze = clamp((vDistance - fog.w * 0.18) / fog.w, 0.0, 1.0);
    haze = 1.0 - pow(1.0 - haze, 1.6);
    if (look == 4) alpha *= 1.0 - haze;
    else colour = mix(colour, fog.rgb, haze * (light > 0.9 ? 0.86 : 1.0));
    if (reveal < 20000.0) {
        // Not loaded yet: dark shapes with a glowing grid, until the colour sweeps past
        float ahead = smoothstep(reveal - 260.0, reveal, vDistance);
        vec3 away = 1.0 - abs(n);
        vec3 cell = vWorld / vec3(58.0, 70.0, 58.0);
        vec3 width = max(fwidth(cell), 1e-4);
        vec3 near = abs(fract(cell - 0.5) - 0.5) / width;
        vec3 lines = (1.0 - smoothstep(0.6, 1.6, near)) * step(0.3, away) * clamp(1.6 - width * 4.0, 0.0, 1.0);
        float line = max(lines.x, max(lines.y, lines.z));
        vec3 neon = mix(vec3(0.95, 0.4, 0.13), vec3(0.42, 0.39, 1.0), smoothstep(300.0, 2600.0, vDistance));
        vec3 wire = vec3(0.03, 0.035, 0.07) + neon * line * exp(-vDistance / 3800.0);
        float sweep = exp(-pow((vDistance - reveal) / 130.0, 2.0));
        colour = mix(colour, wire, ahead) + vec3(1.0, 0.6, 0.3) * sweep * (0.25 + line) * step(1.0, reveal);
        if (look == 4) alpha *= 1.0 - ahead;
        else if (look == 5) alpha = mix(alpha, 1.0, ahead);
    }
    alpha *= strength;
    result = vec4(colour * alpha, look == 4 ? 0.0 : alpha);
}`;

const SKY_VERTEX = `#version 300 es
out vec2 at;
void main() {
    at = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
    gl_Position = vec4(at, 1.0, 1.0);
}`;

const SKY_FRAGMENT = `#version 300 es
precision highp float;
in vec2 at;
uniform vec4 lens; // half width, half height, distance to the picture, centre
uniform mat3 turn;
uniform float time, shown;
out vec4 result;
float hash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
}
void main() {
    vec3 d = normalize(turn * vec3(at.x * lens.x, (at.y - lens.w) * lens.y, -lens.z));
    float h = d.y;
    vec3 colour = mix(vec3(0.29, 0.2, 0.52), vec3(0.045, 0.055, 0.105), smoothstep(-0.02, 0.42, h));
    colour = mix(colour, vec3(0.75, 0.3, 0.3), 0.55 * smoothstep(0.3, 0.0, abs(h)) * smoothstep(0.3, 1.0, -d.z));
    // Stars
    vec2 grid = vec2(atan(d.x, -d.z) * 90.0, h * 110.0);
    float star = hash(floor(grid));
    vec2 inCell = fract(grid) - 0.5;
    colour += step(0.985, star) * smoothstep(0.16, 0.0, length(inCell)) * smoothstep(0.15, 0.5, h);
    // The sun at the end of the street, sliced towards the bottom
    vec2 s = vec2(d.x, h - 0.045) / 0.15;
    float r = length(s), edge = fwidth(r);
    float slice = s.y < 0.15 ? smoothstep(0.0, 0.08, abs(fract(s.y * 4.0) - 0.5) - 0.1 - s.y * -0.12) : 1.0;
    float disc = d.z < 0.0 ? (1.0 - smoothstep(1.0 - edge, 1.0 + edge, r)) * slice : 0.0;
    colour = mix(colour, mix(vec3(0.97, 0.3, 0.2), vec3(1.0, 0.68, 0.25), s.y * 0.5 + 0.5), disc);
    if (d.z < 0.0) colour += vec3(0.95, 0.35, 0.15) * 0.28 * exp(-max(r - 1.0, 0.0) * 1.7);
    // A far-off skyline, so the street never ends in nothing
    float a = atan(d.x, -d.z) * 40.0;
    float block = floor(a);
    float roof = 0.015 + 0.075 * hash(vec2(block, 3.0)) * smoothstep(0.5, 4.0, abs(a));
    if (h < roof) {
        vec2 w = vec2(a * 7.0, h * 420.0);
        float lit = step(0.8, hash(floor(w))) * step(0.3, fract(w.x)) * step(0.35, fract(w.y));
        colour = vec3(0.085, 0.075, 0.17) + lit * vec3(0.35, 0.25, 0.2);
    }
    if (h < 0.0) colour = vec3(0.075, 0.07, 0.15);
    result = vec4(mix(vec3(0.03, 0.035, 0.07), colour, shown), 1.0);
}`;

// Rain: streaks scattered through a block of air that travels with the camera
const RAIN_VERTEX = `#version 300 es
layout(location=0) in vec4 drop; // place, speed
layout(location=1) in vec2 end; // 0 or 1 along the streak, side
uniform mat4 view;
uniform vec3 eye;
uniform float time;
out float vAlpha;
void main() {
    vec3 size = vec3(1500.0, 1100.0, 1700.0);
    vec3 p = drop.xyz * size;
    p.y -= time * (900.0 + drop.w * 700.0);
    p.x -= time * 90.0;
    vec3 corner = eye - vec3(size.x * 0.5, size.y * 0.5, size.z);
    p = corner + mod(p - corner, size);
    float len = 22.0 + drop.w * 34.0;
    p += vec3(-0.09, -1.0, 0.0) * len * end.x;
    vec4 q = view * vec4(p, 1.0);
    q.x += end.y * 0.0011 * q.w;
    gl_Position = q;
    vAlpha = p.y < 0.0 ? 0.0 : (0.1 + 0.3 * drop.w) * smoothstep(60.0, 320.0, q.w) * (1.0 - end.x * 0.7);
}`;
const RAIN_FRAGMENT = `#version 300 es
precision mediump float;
in float vAlpha;
out vec4 result;
uniform float shown;
void main() { result = vec4(vec3(0.75, 0.82, 1.0) * vAlpha * shown, 0.0); }`;

// ---------- Drawing ----------

function program(gl, vertex, fragment) {
    const it = gl.createProgram();
    for (const [type, source] of [
        [gl.VERTEX_SHADER, vertex],
        [gl.FRAGMENT_SHADER, fragment],
    ]) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        gl.attachShader(it, shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) {
            throw new Error(gl.getShaderInfoLog(shader));
        }
    }
    gl.linkProgram(it);
    const uniforms = {};
    for (let i = 0; i < gl.getProgramParameter(it, gl.ACTIVE_UNIFORMS); i++) {
        const { name } = gl.getActiveUniform(it, i);
        uniforms[name] = gl.getUniformLocation(it, name);
    }
    return { it, uniforms };
}

export class Renderer {
    constructor(canvas) {
        const gl = canvas.getContext("webgl2", { antialias: true, alpha: true });
        if (!gl) throw new Error("WebGL2 is not available");
        this.gl = gl;
        this.canvas = canvas;
        this.main = program(gl, VERTEX, FRAGMENT);
        this.sky = program(gl, SKY_VERTEX, SKY_FRAGMENT);
        this.rain = program(gl, RAIN_VERTEX, RAIN_FRAGMENT);
        this.empty = gl.createVertexArray();
        this.meshes = [];
        this.buildRain(700);
        gl.enable(gl.DEPTH_TEST);
        gl.enable(gl.CULL_FACE);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.depthFunc(gl.LEQUAL);
    }

    buildRain(count) {
        const { gl } = this;
        const data = [];
        for (let i = 0; i < count; i++) {
            const drop = [Math.random(), Math.random(), Math.random(), Math.random()];
            for (const end of [
                [0, -1],
                [0, 1],
                [1, 1],
                [0, -1],
                [1, 1],
                [1, -1],
            ]) {
                data.push(...drop, ...end);
            }
        }
        this.rainArray = gl.createVertexArray();
        gl.bindVertexArray(this.rainArray);
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
        gl.enableVertexAttribArray(0);
        gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 24, 0);
        gl.enableVertexAttribArray(1);
        gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 24, 16);
        this.rainCount = count * 6;
    }

    upload(mesh) {
        const { gl } = this;
        const array = gl.createVertexArray();
        const buffer = gl.createBuffer();
        gl.bindVertexArray(array);
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh.data), gl.STATIC_DRAW);
        let offset = 0;
        [3, 3, 3, 2, 4].forEach((size, i) => {
            gl.enableVertexAttribArray(i);
            gl.vertexAttribPointer(i, size, gl.FLOAT, false, FLOATS * 4, offset);
            offset += size * 4;
        });
        const ready = { array, buffer, count: mesh.data.length / FLOATS };
        this.meshes.push(ready);
        return ready;
    }

    useAtlas(atlas) {
        const { gl } = this;
        this.texture ??= gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, this.texture);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas.canvas);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        const sharp = gl.getExtension("EXT_texture_filter_anisotropic");
        if (sharp) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    }

    clear() {
        this.meshes.forEach(({ array, buffer }) => {
            this.gl.deleteVertexArray(array);
            this.gl.deleteBuffer(buffer);
        });
        this.meshes = [];
    }

    // Start a picture. "eye" is x, h, z, yaw, pitch; "distance" is the focal length in CSS pixels;
    // "middle" is how far down the picture its centre sits (0 to 1)
    begin({ eye, width, height, distance, middle, time, fog, reveal = 1 }) {
        const { gl, canvas, main } = this;
        const ratio = Math.min(2, devicePixelRatio || 1);
        const [w, h] = [Math.round(width * ratio), Math.round(height * ratio)];
        if (canvas.width !== w || canvas.height !== h) [canvas.width, canvas.height] = [w, h];
        gl.viewport(0, 0, w, h);
        gl.depthMask(true);
        gl.disable(gl.BLEND);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

        const [near, far] = [8, 24000];
        const centre = 1 - 2 * middle;
        const lens = [
            [(2 * distance) / width, 0, 0, 0],
            [0, (2 * distance) / height, 0, 0],
            [0, -centre, -(far + near) / (far - near), -1],
            [0, 0, (-2 * far * near) / (far - near), 0],
        ].flat();
        this.eye = eye;
        this.time = time;
        this.view = mat.chain(
            lens,
            mat.turnX(-eye.pitch),
            mat.turnY(eye.yaw),
            mat.move(-eye.x, -eye.h, -eye.z)
        );
        this.lens = [width / 2, height / 2, distance, centre];
        gl.useProgram(main.it);
        gl.uniformMatrix4fv(main.uniforms.view, false, this.view);
        gl.uniform1f(main.uniforms.time, time);
        gl.uniform4fv(main.uniforms.fog, fog);
        gl.uniform1f(main.uniforms.strength, 1);
        this.shown = reveal;
        gl.uniform1f(main.uniforms.reveal, reveal < 1 ? reveal ** 2.4 * 12000 : 99999);
    }

    drawSky() {
        const { gl, sky, eye } = this;
        gl.useProgram(sky.it);
        gl.bindVertexArray(this.empty);
        gl.uniform4fv(sky.uniforms.lens, this.lens);
        const turn = mat.multiply(mat.turnY(-eye.yaw), mat.turnX(eye.pitch));
        gl.uniformMatrix3fv(
            sky.uniforms.turn,
            false,
            [0, 1, 2, 4, 5, 6, 8, 9, 10].map(i => turn[i])
        );
        gl.depthMask(false);
        gl.uniform1f(sky.uniforms.shown, this.shown);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.depthMask(true);
    }

    // Draw a list of { mesh, model, tile }. "see" makes them see-through, "mirror" draws them
    // upside down, as a reflection
    draw(list, { see = false, mirror = false, strength = 1 } = {}) {
        const { gl, main } = this;
        const { uniforms } = main;
        gl.useProgram(main.it);
        gl.uniform1f(uniforms.mirror, mirror ? -1 : 1);
        gl.uniform1f(uniforms.strength, strength);
        gl.frontFace(mirror ? gl.CW : gl.CCW);
        gl[see ? "enable" : "disable"](gl.BLEND);
        gl.depthMask(!see);
        for (const { mesh, model, tile } of list) {
            if (!mesh.count) continue;
            gl.uniformMatrix4fv(uniforms.model, false, model ?? mat.identity());
            gl.uniform4fv(
                uniforms.tile,
                tile ? [tile[0], tile[1], tile[2] - tile[0], tile[3] - tile[1]] : [0, 0, 0, 0]
            );
            gl.bindVertexArray(mesh.array);
            gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
        }
        gl.frontFace(gl.CCW);
        gl.depthMask(true);
    }

    drawRain() {
        const { gl, rain, eye } = this;
        gl.useProgram(rain.it);
        gl.bindVertexArray(this.rainArray);
        gl.uniformMatrix4fv(rain.uniforms.view, false, this.view);
        gl.uniform3f(rain.uniforms.eye, eye.x, eye.h, eye.z);
        gl.uniform1f(rain.uniforms.time, this.time);
        gl.enable(gl.BLEND);
        gl.depthMask(false);
        gl.disable(gl.CULL_FACE);
        gl.uniform1f(rain.uniforms.shown, this.shown);
        gl.drawArrays(gl.TRIANGLES, 0, this.rainCount);
        gl.enable(gl.CULL_FACE);
        gl.depthMask(true);
    }
}
