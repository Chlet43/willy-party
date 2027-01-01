// node prueba.mjs — juega partidas completas con jugadores automaticos y revisa las reglas.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Partida, CASILLAS, PREMIOS, MAX_PREMIOS } from "./motor.js";
import { JUEGOS, crearBanco } from "./juegos.js";
import { publicacion, separar, leerPublicacion } from "./red.js";

const leer = (f) => JSON.parse(readFileSync(new URL(f, import.meta.url), "utf8"));
const preguntas = leer("datos/preguntas.json"), sets = leer("datos/ordenar.json");
const vistos = new Set();

for (const q of preguntas) assert(q.alternativas[q.correcta], q.id);

function crear(n, rondas, elegir) {
  const io = {
    pausa: async () => {},
    escena: (e) => { if (e.titulo) vistos.add(e.titulo); },
    pintar: (p) => {
      for (const j of p.js) {
        assert(j.monedas >= 0, "monedas negativas");
        assert(j.premios.length <= MAX_PREMIOS, "demasiados premios");
        assert(j.pos >= 0 && j.pos < CASILLAS.length, "fuera del tablero");
      }
      assert(p.estrella > 0 && p.estrella < CASILLAS.length);
    },
    pedir: async (id, vista) => {
      const libres = vista.botones.filter((b) => !b.off);
      assert(libres.length, "sin botones: " + vista.titulo);
      assert.equal(new Set(vista.botones.map((b) => b.v)).size, vista.botones.length, "valores repetidos");
      return elegir(id, vista, libres);
    },
  };
  const jugadores = Array.from({ length: n }, (_, i) => ({ id: "j" + i, nombre: "J" + i, ficha: "🐷" }));
  return new Partida({ jugadores, rondas, io, banco: crearBanco(preguntas, sets) });
}
const unoDe = (libres) => libres[Math.floor(Math.random() * libres.length)].v;
const alAzar = (_, vista, libres) => (Math.random() < 0.05 ? null
  : vista.largo ? Array.from({ length: vista.largo }, () => unoDe(libres)) : unoDe(libres));

for (let k = 0; k < 300; k++) {
  const p = crear(2 + (k % 5), 12, alAzar);
  let estrellas = 0;
  const comprar = p.ofrecerEstrella.bind(p);
  p.ofrecerEstrella = async (j) => { const a = j.estrellas; await comprar(j); estrellas += j.estrellas - a; };
  await p.jugar();
  assert.equal(p.js.reduce((s, j) => s + j.estrellas, 0), estrellas, "las estrellas no se roban");
}
for (const x of Object.values(JUEGOS)) assert(vistos.has(x.nombre), "nunca salio " + x.nombre);
for (const x of Object.values(PREMIOS)) assert([...vistos].some((t) => t.endsWith(`le tocó ${x.nombre}`)), "nunca salio " + x.nombre);

// Los minijuegos premian al que acierta y no al que falla o no responde.
const bien = (j, v, libres) => {
  if (j === "j1") return null;
  const q = preguntas.find((x) => x.pregunta === v.titulo);
  if (q) return libres.find((b) => b.t === q.alternativas[q.correcta]).v;
  const s = sets.find((x) => x.criterio === v.titulo);
  if (s) {
    if (libres[0].v === "listo") return "listo";
    const orden = (b) => s.items.findIndex((i) => i.texto === b.t);
    return libres.filter((b) => orden(b) >= 0).sort((a, b) => orden(a) - orden(b))[0].v;
  }
  const sel = libres.find((b) => b.c === "sel");
  const par = libres.find((b) => libres.some((c) => c.v !== b.v && c.t === b.t) && b !== sel);
  return par.v;
};
for (const id of ["pregunta", "ordenar", "iguales"]) {
  const p = crear(2, 1, bien);
  p.js.sort((a, b) => a.id.localeCompare(b.id));
  const [a, b] = await JUEGOS[id].jugar(p, p.js);
  assert(a > 0.95, `${id}: acertar todo dio ${a}`);
  assert.equal(b, 0, `${id}: no responder dio ${b}`);
}
{
  const p = crear(4, 1, alAzar);
  const pts = await JUEGOS.bomba.jugar(p, p.js);
  assert.deepEqual([...pts].sort(), [0, 0.25, 0.5, 1]);
}
{ // Los colores: quien repite lo que se encendio en la pantalla gana; quien no responde queda en 0
  for (const n of [1, 2]) {
    let serie = [], turnos = 0;
    const p = crear(2, 1, (j) => { turnos++; const v = serie; if (j === "j0") serie = []; return j === "j0" ? v : null; });
    p.js.sort((a, b) => a.id.localeCompare(b.id));
    p.io.escena = (e) => { const i = e.celdas.findIndex((c) => c.c.includes("luz")); if (i >= 0) serie.push(i); };
    const pts = await JUEGOS.colores.jugar(p, p.js.slice(0, n));
    assert.deepEqual(pts, n === 1 ? [1] : [0.1, 0]);
    assert.equal(turnos, n === 1 ? 6 : 2);
  }
}
{ // dos mensajes pegados que llegan de a pedacitos
  const a = { m: "ñandú 🐷" }, b = { m: "x".repeat(20000) }, listos = [];
  const todo = [...publicacion("sala/pc", a), ...publicacion("sala/pc", b)];
  let resto = new Uint8Array(), l;
  for (let i = 0; i < todo.length; i += 7001 - (i ? 0 : 7000)) {
    [l, resto] = separar(new Uint8Array([...resto, ...todo.slice(i, i + 7001 - (i ? 0 : 7000))]));
    listos.push(...l);
  }
  assert.equal(resto.length, 0);
  assert.deepEqual(listos.map((p) => leerPublicacion(p.cuerpo)), [a, b]);
}
console.log("Todo bien: 300 partidas completas");
