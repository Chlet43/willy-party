// node prueba.mjs — juega partidas completas con jugadores automaticos y revisa las reglas.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Partida, CASILLAS, PREMIOS, MAX_PREMIOS } from "./motor.js?v=8";
import { JUEGOS, crearBanco } from "./juegos.js?v=8";
import { EJEMPLOS } from "./tablas.js?v=8";
import { Carrera, INFANTILES, META } from "./infantil.js?v=8";
import { publicacion, separar, leerPublicacion } from "./red.js";

const leer = (f) => JSON.parse(readFileSync(new URL(f, import.meta.url), "utf8"));
const preguntas = leer("datos/preguntas.json"), sets = leer("datos/ordenar.json");
const vistos = new Set();

for (const q of preguntas) assert(q.alternativas[q.correcta], q.id);

function crear(n, rondas, elegir, Juego = Partida) {
  const io = {
    pausa: async () => {},
    voz: (t) => assert(t && !t.includes("undefined"), t),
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
      assert(libres.length || vista.entrada || vista.reflejo, "sin botones: " + vista.titulo);
      assert.equal(new Set(vista.botones.map((b) => b.v)).size, vista.botones.length, "valores repetidos");
      return elegir(id, vista, libres);
    },
  };
  const jugadores = Array.from({ length: n }, (_, i) => ({ id: "j" + i, nombre: "J" + i, ficha: "🐷" }));
  if (n === 2 && Juego === Partida) jugadores.push({ id: "bot", nombre: "Robi", ficha: "🤖", bot: true });
  return new Juego({ jugadores, rondas, io, banco: crearBanco(preguntas, sets) });
}
const unoDe = (libres) => libres[Math.floor(Math.random() * libres.length)].v;
const alAzar = (_, vista, libres) => (Math.random() < 0.05 ? null
  : vista.entrada ? (vista.entrada.tipo === "texto" ? "mentira " + Math.floor(Math.random() * 3) : Math.floor(Math.random() * 3000))
  : vista.reflejo ? Math.floor(Math.random() * 1200) - 100
  : vista.largo ? Array.from({ length: vista.largo }, () => unoDe(libres)) : unoDe(libres));

for (let k = 0; k < 300; k++) {
  const p = crear(2 + (k % 5), 12, alAzar);
  let estrellas = 0;
  const comprar = p.ofrecerEstrella.bind(p);
  p.ofrecerEstrella = async (j) => { const a = j.estrellas; await comprar(j); estrellas += j.estrellas - a; };
  const meta = p.meta.bind(p);
  p.meta = async (j) => { const a = j.estrellas; await meta(j); estrellas += j.estrellas - a; };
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
const personas = (p) => p.js.filter((j) => !j.bot).sort((a, b) => a.id.localeCompare(b.id));
for (const id of ["pregunta", "ordenar", "iguales"]) {
  const p = crear(2, 1, bien);
  const [a, b] = await JUEGOS[id].jugar(p, personas(p));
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
    p.io.escena = (e) => { const i = e.celdas.findIndex((c) => c.c.includes("luz")); if (i >= 0) serie.push(i); };
    const pts = await JUEGOS.colores.jugar(p, personas(p).slice(0, n));
    assert.deepEqual(pts, n === 1 ? [1] : [0.1, 0]);
    assert.equal(turnos, n === 1 ? 6 : 2);
  }
}
for (const [id, x] of Object.entries(JUEGOS)) for (let k = 0; k < 100; k++) {
  const p = crear(2 + (k % 5), 1, alAzar);
  const pts = await x.jugar(p, p.js);
  assert(pts.length === p.js.length && pts.every((n) => n >= 0 && n <= 1), `${id}: puntajes ${pts}`);
}
{ // Los juegos nuevos, con respuestas conocidas de tres personas
  const con = async (id, elegir) => JUEGOS[id].jugar(...((p) => [p, personas(p)])(crear(3, 1, elegir)));
  const numero = { j0: 0, j1: 1e9, j2: null };
  const cerca = await con("masomenos", (j) => numero[j]);
  assert(cerca[0] > cerca[1] && cerca[1] > 0 && cerca[2] === 0, `masomenos ${cerca}`);
  assert.deepEqual(await con("mayoria", (j) => (j === "j2" ? 1 : 0)), [1, 1, 0]);
  const reflejo = await con("reflejos", (j) => ({ j0: 250, j1: 600, j2: -1 })[j]);
  assert(reflejo[0] > reflejo[1] && reflejo[1] > 0 && reflejo[2] === 0, `reflejos ${reflejo}`);
  // j0 inventa y los otros dos caen: 2 puntos de 4. Nadie ve su propia mentira entre las opciones.
  const miente = await con("mentiroso", (j, v, libres) => {
    if (v.entrada) return j === "j0" ? "Zanahoria cósmica" : null;
    const mia = libres.find((b) => b.t === "Zanahoria cósmica");
    assert.equal(!mia, j === "j0");
    return j === "j0" ? null : mia.v;
  });
  assert.deepEqual(miente, [0.5, 0, 0]);
}
{ // el jugador virtual solo entra en las partidas de dos y nunca usa el telefono
  const p = crear(2, 1, (id, v, libres) => { assert.notEqual(id, "bot"); return alAzar(id, v, libres); });
  let juegos = 0;
  const de = p.minijuegoDeTodos.bind(p);
  p.minijuegoDeTodos = () => { juegos++; return de(); };
  await p.jugar();
  assert.equal(p.js.length, 3);
  assert.equal(juegos, 3, "un minijuego despues de cada turno");
}
{ // la meta regala una estrella al pasar, y retroceder por ella no sirve para ganar otra
  const p = crear(3, 1, () => "no"), [j, r] = p.js;
  p.estrella = 15;
  j.pos = 28;
  await p.mover(j, 4);
  assert.deepEqual([j.pos, j.estrellas, j.monedas], [2, 1, 20]);
  await p.mover(j, -4);
  await p.mover(j, 4);
  assert.equal(j.estrellas, 1);
  await p.mover(j, 30);
  assert.equal(j.estrellas, 2);
  await p.mover(j, -4);
  p.cambiar(j, r);
  await p.mover(r, 4);
  assert.equal(r.estrellas, 0, "el que toma ese lugar tampoco");
}
{ // cada minijuego se explica una sola vez por partida
  assert.deepEqual(Object.keys(EJEMPLOS).sort(), Object.keys(JUEGOS).sort());
  const p = crear(3, 15, alAzar), veces = [];
  const de = p.ejemplo.bind(p);
  p.ejemplo = (id) => { veces.push(id); return de(id); };
  await p.jugar();
  assert.deepEqual([...veces].sort(), Object.keys(JUEGOS).sort());
}
{ // Carrera infantil: termina siempre, gana quien llega, y todos los juegos dan puntajes validos
  for (let k = 0; k < 200; k++) {
    const p = crear(2 + (k % 5), 0, alAzar, Carrera);
    let fin;
    const escena = p.io.escena;
    p.io.escena = (e) => { if (e.podio) fin = e; escena(e); };
    await p.jugar();
    assert(fin.podio[0].pos >= META && fin.podio[0].pos === Math.max(...p.js.map((j) => j.pos)));
  }
  for (const [id, x] of Object.entries(INFANTILES)) for (let k = 0; k < 50; k++) {
    const p = crear(2 + (k % 5), 0, alAzar, Carrera), pts = await x.jugar(p, p.js);
    assert(p.ejemplos[id] && pts.length === p.js.length && pts.every((n) => n >= 0 && n <= 1), `${id}: ${pts}`);
  }
  const avanza = async (...pts) => { const p = crear(pts.length, 0, alAzar, Carrera); await p.avanzar(pts); return p.js.map((j) => j.pos); };
  assert.deepEqual(await avanza(0.9, 0.5, 0.2), [2, 1, 0]);
  assert.deepEqual(await avanza(0.4, 0), [2, 1]);
  assert.deepEqual(await avanza(1, 1, 0.3), [2, 2, 1]);
  assert.deepEqual(await avanza(0, 0), [1, 1]);
  { // en el juego de lectura la voz no dice el animal antes de que respondan
    let dicho = [];
    const p = crear(3, 0, (j, v, libres) => { assert.deepEqual(dicho.splice(0).slice(-1), j === "j0" ? ["¿Qué dice aquí?"] : []); return libres[0].v; }, Carrera);
    p.js.sort((a, b) => a.id.localeCompare(b.id));
    p.io.voz = (t) => dicho.push(t);
    await INFANTILES.quien.jugar(p, p.js);
  }
  // j0 toca los cinco correctos; j1, cinco veces el mismo
  const p = crear(2, 0, (j, v, libres) => {
    const van = libres.filter((b) => v.titulo.endsWith(b.t)).map((b) => b.v);
    return j === "j0" ? van : Array(5).fill(van[0]);
  }, Carrera);
  p.js.sort((a, b) => a.id.localeCompare(b.id));
  const [a, b] = await INFANTILES.juntar.jugar(p, p.js);
  assert(a > 0.95 && b > 0.15 && b < 0.25, `juntar ${a} ${b}`);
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
