const canvas = document.getElementById("viewport");
const ctx = canvas.getContext("2d");

const scale = 60;
const width = 13 * scale;
const height = 13 * scale;

canvas.width = width;
canvas.height = height;

const BACKGROUND = `rgb(255, 228, 196)`;
const FOREGROUND = "black";
const BASE_SHADE = { r: 255, g: 228, b: 196 };

const render_e = {
    "wired" : 0,
    "sillhouette": 1,
    "solid": 2
};
const FPS = 60;
const dt = 1 / FPS;
const lt = normalize({ x: 0, y: 1, z: 0 });

let dz = 2;
let angle = 0;

let sel_method = render_e["wired"];
let amb_lt = 0.15;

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
  ctx.lineWidth = 2;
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

function faces_with_edges(f, fill, stroke) {
  const sv = f.map((i) => screen(project(i)));

  ctx.beginPath();
  ctx.moveTo(sv[0].x, sv[0].y);

  for (let i = 1; i < sv.length; i++) {
    ctx.lineTo(sv[i].x, sv[i].y);
  }

  ctx.closePath();

  ctx.fillStyle = fill;
  ctx.fill();

  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1;
  ctx.stroke();
}

function faces_with_sillhouette(f, fill) {
  const sv = f.face.map((i) => screen(project(i)));

  ctx.beginPath();
  ctx.moveTo(sv[0].x, sv[0].y);

  for (let i = 1; i < sv.length; i++) {
    ctx.lineTo(sv[i].x, sv[i].y);
  }

  ctx.closePath();

  ctx.fillStyle = fill;
  ctx.fill();

  for (e of f.visible_e) {
    const a = f.indices.indexOf(e[0]);
    const b = f.indices.indexOf(e[1]);
    line(sv[a], sv[b]);
  }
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

let init_a = {xy: 0, yz: 0, xz: 0};

function init_rotate({ x, y, z }) {
  let pt = rotate_xy({x, y, z}, init_a.xy);
  pt = rotate_yz(pt, init_a.yz);
  pt = rotate_xz(pt, init_a.xz);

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

function depth(f) {
  return (f[0].z + f[1].z + f[2].z) / 3;
}

function is_visible(f) {
  return dot(normal(f), f[0]) < 0;
}

function brightness(f) {
    const shade = Math.max(dot(normal(f), lt), 0);
    return (1-shade)*amb_lt+shade;
}

function transform(p) {
    return translate_z(init_rotate(rotate_xz(p, angle)), dz);
}

let paused = false;

function frame() {
  if (!paused && !dragging) angle += Math.PI * dt;
  clear();
  const edge_d = new Map();
  const faces = [];

  //============================ Draw Data ==============================
  for (f of fs) {
    if (f.length !== 3) throw new Error("faces arent 3 sided");

    const ff = f.map((i) => transform(vs[i]));
    if (!is_visible(ff)) continue;

    faces.push({
      indices: f,
      face: ff,
      normal: normal(ff),
      depth: depth(ff),
      visible_e: f.map((i, idx) => [f[idx], f[(idx + 1) % 3]]),
    });

    for (let i = 0; i < f.length; i++) {
      const a = f[i];
      const b = f[(i + 1) % f.length];

      const key = `${Math.min(a, b)}:${Math.max(a, b)}`;
      if (edge_d.has(key)) edge_d.set(key, edge_d.get(key) + 1);
      else edge_d.set(key, 1);
    }
  }

  for (f of faces) {
    f.visible_e = f.visible_e.filter(
      (i) =>
        edge_d.get(`${Math.min(i[0], i[1])}:${Math.max(i[0], i[1])}`) === 1,
    );
  }
  faces.sort((a, b) => b.depth - a.depth);

  //============================ Wired-Solids ==============================
  if (sel_method === render_e["wired"]) {
    for (f of faces) {
      faces_with_edges(f.face, BACKGROUND, FOREGROUND);
    }
  }

  //============================ Sillhouette ===============================
  if (sel_method === render_e["sillhouette"]) {
    for (f of faces) {
      faces_with_sillhouette(f, BACKGROUND);
    }
  }

  //=============================== Solids =================================
  if (sel_method === render_e["solid"]) {
    for (f of faces) {
      face(f.face, shade(brightness(f.face)));
    }
  }
  setTimeout(frame, 1000 / FPS);
}

setTimeout(frame, 1000 / FPS);


//===============================Settings==================================
function change_render_method(e){
    sel_method = render_e[e.target.value];
    if (sel_method===render_e["solid"]){
	amb_lt_picker.style.visibility = "visible";
    } else {
	amb_lt_picker.style.visibility = "hidden";
    }
}

function change_amb_lt(e) {
    amb_lt = e.target.value;
}
const render_opts = document.querySelectorAll('input[name="render"]');
render_opts.forEach((opt)=>{
    opt.addEventListener("change", change_render_method);
});

const amb_lt_picker = document.querySelector('#amb_lt');
amb_lt_picker.style.visibility = "hidden";
amb_lt_picker.addEventListener("input", change_amb_lt);


//=============================3d Controls=============================
let dragging = false;
let x = 0;
let y = 0;
let sensitivity = 0.0001;

window.addEventListener("keydown", (e) => {
    e.preventDefault();
    if (e.repeat) return ;
    if (dragging) return;
    if (e.code==="Space") paused = !paused;
});

const clamp = (s, e, v) => Math.min(e, Math.max(s, v));
window.addEventListener("wheel", (e) => {
    e.preventDefault();
    dz += e.deltaY * -0.01;
    dz = clamp(1, 7, dz);
});

window.addEventListener("pointerdown", (e) => {
    dragging = true;
    x = e.offsetX;
    y = e.offsetY;
});

window.addEventListener("pointermove", (e) => {
    if(dragging) {
	init_a.yz = clamp(-359, 360, init_a.yz + (y - e.offsetY)*sensitivity);
	init_a.xz = clamp(-359, 360, init_a.xz - (x - e.offsetX)*sensitivity);
    }
});

window.addEventListener("pointerup", (e) => {
    dragging = false;
    init_a.yz = clamp(-359, 360, init_a.yz + (y - e.offsetY)*sensitivity);
    init_a.xz = clamp(-359, 360, init_a.xz - (x - e.offsetX)*sensitivity);
    console.log(init_a);
});
