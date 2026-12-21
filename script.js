const canvas = document.getElementById("viewport");
const ctx = canvas.getContext("2d");

const scale = 60;
const width = 13 * scale;
const height = 13 * scale;

canvas.width = width;
canvas.height = height;

const BACKGROUND = "black";
const FOREGROUND = "green";
const BASE_SHADE = { r: 255, g: 255, b: 0 };

function clear() {
  ctx.fillStyle = BACKGROUND;
  ctx.fillRect(0, 0, width, height);
}

function screen({ x, y }) {
  const xs = (x + 1) * 0.5; // -1 ->  1: 0 -> 1
  const ys = (y - 1) * -0.5; //  1 -> -1: 0 -> 1

  return { x: xs * width, y: ys * height };
}

function point({ x, y }) {
  const s = 10;
  ctx.fillStyle = FOREGROUND;

  ctx.fillRect(x - s / 2, y - s / 2, s, s);
}

function line(p1, p2) {
  ctx.lineWidth = 1;
  ctx.strokeStyle = FOREGROUND;
  ctx.beginPath();
  ctx.moveTo(p1.x, p1.y);
  ctx.lineTo(p2.x, p2.y);
  ctx.stroke();
}

function face(f, fill) {
  const sv = f.map((i) => screen(project(i)));

  ctx.beginPath();
  ctx.moveTo(sv[0].x, sv[0].y);

  for (let i = 1; i < sv.length; i++) {
    ctx.lineTo(sv[i].x, sv[i].y);
  }

  ctx.closePath();

  ctx.fillStyle = fill;
  ctx.fill();
}

function shade(i) {
  return `rgb(${BASE_SHADE.r * i},${BASE_SHADE.g * i},${BASE_SHADE.b * i})`;
}

function project({ x, y, z }) {
  return { x: x / z, y: y / z };
}

function translate_z({ x, y, z }, dz) {
  return { x: x, y: y, z: z + dz };
}

function rotate_xz({ x, y, z }, angle) {
  return {
    x: x * Math.cos(angle) - z * Math.sin(angle),
    y: y,
    z: x * Math.sin(angle) + z * Math.cos(angle),
  };
}

function rotate_xy({ x, y, z }, angle) {
  return {
    x: x * Math.cos(angle) - y * Math.sin(angle),
    y: x * Math.sin(angle) + y * Math.cos(angle),
    z: z,
  };
}

function rotate_yz({ x, y, z }, angle) {
  return {
    x: x,
    y: y * Math.cos(angle) - z * Math.sin(angle),
    z: y * Math.sin(angle) + z * Math.cos(angle),
  };
}

function init_rotate({ x, y, z }) {
  const pt = rotate_yz(rotate_xy({ x, y, z }, Math.PI / 6), Math.PI / 6);

  return pt;
}

function normalize(v) {
  const n = Math.sqrt(v.x ** 2 + v.y ** 2 + v.z ** 2);
  if (n === 0) throw new Error("0 vector is meaningless in the context");
  return { x: v.x / n, y: v.y / n, z: v.z / n };
}

function vec(p1, p2) {
  const x = p2.x - p1.x;
  const y = p2.y - p1.y;
  const z = p2.z - p1.z;

  return normalize({ x: x, y: y, z: z });
}

function cross(v1, v2) {
  return {
    x: v1.y * v2.z - v1.z * v2.y,
    y: v1.z * v2.x - v1.x * v2.z,
    z: v1.x * v2.y - v1.y * v2.x,
  };
}

function dot(v1, v2) {
  return v1.x * v2.x + v1.y * v2.y + v1.z * v2.z;
}

function normal(f) {
  const v1 = vec(f[0], f[1]);
  const v2 = vec(f[0], f[2]);
  return normalize(cross(v1, v2));
}

function is_visible(f) {
  return dot(normal(f), f[0]) < 0;
}

function brightness(f) {
  const ambient = 0.15;
  const shade = Math.max(dot(normal(f), lt), 0);
  return ambient + (1 - ambient) * shade;
}

function transform(p) {
  return translate_z(rotate_xz(p, angle), dz);
}

const FPS = 60;
const dt = 1 / FPS;
const lt = normalize({ x: 0, y: 1, z: 0 });

let dz = 2;
let angle = 0;

function frame() {
  angle += Math.PI * dt;
  clear();

  const edges = new Map();

  //============================ Drawing Faces ==============================
  for (f of fs) {
    if (f.length !== 3) throw new Error("faces arent 3 sided");

    const ff = f.map((i) => transform(vs[i]));
    if (!is_visible(ff)) continue;

    face(ff, shade(brightness(ff)));

    for (let i = 0; i < f.length; i++) {
      const a = f[i];
      const b = f[(i + 1) % f.length];

      const key = `${Math.min(a, b)}:${Math.max(a, b)}`;
      if (edges.has(key)) edges.set(key, edges.get(key) + 1);
      else edges.set(key, 1);
    }
  }

  //============================ Drawing Edges ===============================
  /*for (const [key, count] of edges) {
    if (count !== 1) continue;
    const [a, b] = key.split(":").map(Number);

    let p1 = transform(vs[a]);
    let p2 = transform(vs[b]);
    line(screen(project(p1)), screen(project(p2)));
  }*/
  setTimeout(frame, 1000 / FPS);
}

setTimeout(frame, 1000 / FPS);
