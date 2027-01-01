// Los minijuegos. jugar(p, js) devuelve un puntaje de 0 a 1 por jugador, en el mismo orden.
// El ultimo dato de p.pedir dice como juega el jugador virtual (ver Partida.pedir en motor.js).
import { NUMEROS, MENTIRAS, DILEMAS, ANIMALES } from "./tablas.js?v=7";

const EMOJIS = [..."🍎🍌🍇🍉🍓🍍🥑🌽🍕🍔🌭🍩🍪🎂🍿🚗🚲🚀🚁⛵🎸🎺🥁🎨🎯⚽🏀🎾🌵🌻🍄🌈⚡🔥🐶🐱🐸🐵🐧🐙🦋🐝🐢🦖"];

// En cada tabla sale un `no` entre cinco `si`.
const INTRUSOS = [
  ["Aves", "Cóndor,Pingüino,Avestruz,Gaviota,Colibrí,Búho", "Murciélago,Abeja,Mariposa"],
  ["Mamíferos", "Ballena,Delfín,Murciélago,Ornitorrinco,Elefante,Canguro", "Tiburón,Pingüino,Cocodrilo"],
  ["Países de Sudamérica", "Perú,Bolivia,Ecuador,Uruguay,Colombia,Paraguay", "Costa Rica,Panamá,Honduras"],
  ["Capitales", "Lima,Quito,Bogotá,París,Roma,Ottawa", "Sídney,Estambul,Nueva York,Río de Janeiro"],
  ["Instrumentos de cuerda", "Guitarra,Violín,Arpa,Charango,Contrabajo,Ukelele", "Flauta,Trompeta,Saxofón"],
  ["Planetas", "Marte,Venus,Júpiter,Saturno,Urano,Neptuno", "Luna,Plutón,Sol"],
  ["Ciudades de Chile", "Arica,Temuco,Valdivia,La Serena,Rancagua,Iquique", "Mendoza,Tacna,Bariloche"],
  ["Cítricos", "Limón,Naranja,Pomelo,Mandarina,Lima", "Manzana,Plátano,Sandía"],
  ["Insectos", "Abeja,Hormiga,Mosca,Grillo,Mariposa,Escarabajo", "Araña,Escorpión,Ciempiés"],
  ["Deportes con pelota", "Fútbol,Tenis,Básquetbol,Vóleibol,Rugby,Golf", "Judo,Natación,Esgrima"],
  ["Metales", "Oro,Plata,Cobre,Hierro,Aluminio,Plomo", "Diamante,Vidrio,Carbón"],
  ["Números primos", "2,3,5,7,11,13", "9,15,21"],
  ["Múltiplos de 7", "14,21,28,35,42,49", "27,48,54"],
  ["Personajes de Pixar", "Woody,Nemo,Rayo McQueen,Wall-E,Sulley,Buzz Lightyear", "Shrek,Gru,Pikachu"],
  ["Países de Europa", "Portugal,Grecia,Suecia,Polonia,Austria,Irlanda", "Marruecos,Egipto,Australia"],
  ["Huesos", "Fémur,Tibia,Cúbito,Húmero,Peroné,Costilla", "Bíceps,Hígado,Tráquea"],
  ["Vehículos con ruedas", "Bicicleta,Auto,Camión,Moto,Bus,Tractor", "Lancha,Submarino,Trineo"],
].map(([regla, si, no]) => ({ regla, si: si.split(","), no: no.split(",") }));

// Puntaje de los juegos de rapidez: acertar vale la mitad, el resto lo da el tiempo que sobro.
export const rapidez = (queda, total) => 0.5 + 0.5 * Math.max(0, Math.min(1, queda / total));

async function pregunta(p, js) {
  const MS = 25000;
  const q = p.banco.pregunta(p);
  const alts = p.baraja(q.alternativas.map((t, i) => ({ t, ok: i === q.correcta })));
  const fin = Date.now() + MS;
  const estados = {};
  const base = { titulo: q.pregunta, cols: 3, estados };
  const pinta = () => p.io.escena({ ...base, fin, celdas: alts.map((a) => ({ t: a.t })) });
  pinta();
  const elegidas = await Promise.all(js.map(async (j) => {
    const v = await p.pedir(j, { titulo: q.pregunta, cols: 1, botones: alts.map((a, i) => ({ v: i, t: a.t })) }, MS,
      { v: alts.findIndex((a) => a.ok), acierto: 0.5, demora: [5000, 13000] });
    const queda = fin - Date.now();
    estados[j.id] = "✋";
    pinta();
    return { v, queda };
  }));
  js.forEach((j, i) => (estados[j.id] = alts[elegidas[i].v]?.ok ? "✅" : "❌"));
  p.io.escena({
    ...base, texto: q.dato,
    celdas: alts.map((a, i) => ({ t: a.t, c: a.ok ? "bien" : elegidas.some((e) => e.v === i) ? "mal" : "" })),
  });
  await p.io.pausa(6500);
  return elegidas.map((e) => (alts[e.v]?.ok ? rapidez(e.queda, MS) : 0));
}

async function ordenar(p, js) {
  const MS = 60000, CUANTOS = 5;
  const set = p.banco.ordenar(p);
  // Los sets vienen con 10 elementos ya en orden: se sacan 5 sin alterarlo.
  const van = new Set(p.baraja(set.items.map((_, i) => i)).slice(0, CUANTOS));
  const bien = set.items.filter((_, i) => van.has(i));
  const mezcla = p.baraja(bien);
  const fin = Date.now() + MS;
  const estados = {};
  const pinta = () => p.io.escena({ titulo: set.criterio, cols: CUANTOS, fin, estados, celdas: mezcla.map((x) => ({ t: x.texto })) });
  pinta();
  const puntos = await Promise.all(js.map(async (j) => {
    let puestos = [];
    while (Date.now() < fin) {
      const lleno = puestos.length === CUANTOS;
      const v = await p.pedir(j, {
        titulo: set.criterio, cols: 1,
        ayuda: puestos.map((i, n) => `${n + 1}. ${mezcla[i].texto}`).join("\n") || "Toca primero el que va primero",
        botones: [
          ...(lleno ? [{ v: "listo", t: "✅ ¡Listo!", c: "principal" }] : []),
          ...mezcla.flatMap((x, i) => (puestos.includes(i) ? [] : [{ v: i, t: x.texto }])),
          ...(puestos.length ? [{ v: "deshacer", t: "↩️ Deshacer", c: "suave" }] : []),
        ],
      }, fin - Date.now(), { v: lleno ? "listo" : mezcla.indexOf(bien[puestos.length]), acierto: lleno ? 1 : 0.6, demora: [1500, 4000] });
      if (v === null || v === "listo") break;
      puestos = v === "deshacer" ? puestos.slice(0, -1) : [...puestos, v];
    }
    estados[j.id] = "✋";
    pinta();
    return puestos.filter((i, n) => mezcla[i] === bien[n]).length / CUANTOS;
  }));
  js.forEach((j, i) => (estados[j.id] = `${Math.round(puntos[i] * CUANTOS)} de ${CUANTOS}`));
  p.io.escena({
    titulo: set.criterio, cols: CUANTOS, estados, texto: `En ${set.unidad}`,
    celdas: bien.map((x, i) => ({ t: `${i + 1}. ${x.texto}`, d: String(x.valor), c: "bien" })),
  });
  await p.io.pausa(8000);
  return puntos;
}

// Tablas a ritmo propio: todos reciben las mismas y avanzan solos. `responder` devuelve
// true si la resolvio bien, false si la fallo y null si se acabo el tiempo.
async function carrera(p, js, { titulo, texto, tablas, ms, responder }) {
  const fin = Date.now() + ms;
  const estados = Object.fromEntries(js.map((j) => [j.id, `0 de ${tablas.length}`]));
  const pinta = () => p.io.escena({ icono: "📱", titulo, texto: "¡Mira tu teléfono!", fin, estados });
  pinta();
  const puntos = await Promise.all(js.map(async (j) => {
    let buenas = 0;
    for (const [i, tabla] of tablas.entries()) {
      const r = await responder(j, tabla, `${i + 1} de ${tablas.length}`, fin);
      if (r === null) break;
      if (r) buenas++;
      estados[j.id] = `${buenas} de ${tablas.length}`;
      pinta();
    }
    return (buenas / tablas.length) * rapidez(fin - Date.now(), ms);
  }));
  if (texto) {
    p.io.escena({ titulo: "Los intrusos eran", texto, estados });
    await p.io.pausa(6000);
  }
  return puntos;
}

function intruso(p, js) {
  const tablas = [0, 1, 2].map(() => {
    const { regla, si, no } = p.banco.intruso(p);
    const malo = p.uno(no);
    return { regla, malo, celdas: p.baraja([malo, ...p.baraja(si).slice(0, 5)]) };
  });
  return carrera(p, js, {
    titulo: "El intruso", tablas, ms: 45000,
    texto: tablas.map((t) => `${t.malo} (los demás: ${t.regla})`).join("\n"),
    responder: async (j, t, cual, fin) => {
      const v = await p.pedir(j, {
        titulo: "¿Cuál no pertenece?", ayuda: cual, cols: 2, botones: t.celdas.map((x) => ({ v: x, t: x })),
      }, fin - Date.now(), { v: t.malo, acierto: 0.6, demora: [3000, 8000] });
      return v === null ? null : v === t.malo;
    },
  });
}

function iguales(p, js) {
  const tablas = [0, 1, 2].map(() => {
    const e = p.baraja(EMOJIS).slice(0, 15);
    return p.baraja([...e, e[0]]);
  });
  return carrera(p, js, {
    titulo: "Los iguales", tablas, ms: 60000,
    responder: async (j, t, cual, fin) => {
      let sel = null, ayuda = cual;
      while (Date.now() < fin) {
        const v = await p.pedir(j, {
          titulo: "Toca los dos iguales", ayuda, cols: 4, botones: t.map((x, i) => ({ v: i, t: x, c: i === sel ? "sel" : "" })),
        }, fin - Date.now(), {
          v: t.findIndex((x, i) => i !== sel && (sel === null ? t.indexOf(x) !== t.lastIndexOf(x) : x === t[sel])), acierto: 0.6, demora: [1200, 3000],
        });
        if (v === null) return null;
        if (sel === null) sel = v;
        else if (sel === v) sel = null;
        else if (t[sel] === t[v]) return true;
        else { sel = null; ayuda = "Esos no eran iguales"; }
      }
      return null;
    },
  });
}

async function memorice(p, js) {
  const PARES = p.infantil ? 4 : 6;
  const cartas = p.baraja(p.baraja(p.infantil ? ANIMALES.map((a) => a.e) : EMOJIS).slice(0, PARES).flatMap((e) => [e, e]));
  const dueno = Array(cartas.length).fill(null);
  const pares = js.map(() => 0);
  let abiertas = [];
  const visible = (i) => dueno[i] !== null || abiertas.includes(i);
  const pinta = (j) => p.io.escena({
    titulo: `Juega ${p.quien(j)}`, cols: 4, grande: true,
    estados: Object.fromEntries(js.map((x, i) => [x.id, `Pares: ${pares[i]}`])),
    celdas: cartas.map((e, i) => ({ t: visible(i) ? e : "❔", c: dueno[i] !== null ? "bien" : abiertas.includes(i) ? "sel" : "" })),
  });
  // El tope de turnos evita que quede pegado si todos sueltan el telefono.
  for (let turno = 0, k = 0; k < 40 && dueno.includes(null); k++) {
    const j = js[turno];
    abiertas = [];
    p.voz(`Le toca a ${j.nombre}`);
    while (abiertas.length < 2) {
      pinta(j);
      const v = await p.pedir(j, {
        titulo: "Busca un par", cols: 4, gigante: p.infantil,
        botones: cartas.map((e, i) => ({ v: i, t: visible(i) ? e : "❔", off: visible(i), c: dueno[i] !== null ? "bien" : "" })),
      }, p.infantil ? 30000 : 15000);
      if (v === null) break;
      abiertas.push(v);
    }
    pinta(j);
    if (abiertas.length === 2 && cartas[abiertas[0]] === cartas[abiertas[1]]) {
      abiertas.forEach((i) => (dueno[i] = j.id));
      pares[turno]++;
      pinta(j);
      await p.io.pausa(900);
    } else {
      await p.io.pausa(1800);
      turno = (turno + 1) % js.length;
    }
  }
  return pares.map((n) => n / PARES);
}

async function vasos(p, js) {
  const N = p.infantil ? 3 : 4, MS = 15000;
  const pos = Array.from({ length: N }, (_, i) => i); // pos[vaso] = lugar en la mesa
  const bola = p.azar(0, N - 1);
  const estados = {};
  const pinta = (mas) => p.io.escena({ titulo: "¿Dónde quedó la moneda?", vasos: [...pos], bola, estados, ...mas });
  pinta({ abre: true, texto: "Memoriza el vaso" });
  await p.io.pausa(2500);
  pinta({ texto: "¡Ojo!" });
  await p.io.pausa(700);
  for (let k = 0; k < (p.infantil ? 6 : 12); k++) {
    const [a, b] = p.baraja(pos.keys());
    [pos[a], pos[b]] = [pos[b], pos[a]];
    const ms = p.infantil ? 1000 - k * 40 : 620 - k * 25;
    pinta({ texto: "¡Ojo!", ms });
    await p.io.pausa(ms + 40);
  }
  const fin = Date.now() + MS;
  p.voz("¿Dónde quedó la moneda?");
  pinta({ fin, texto: p.infantil ? "Toca el vaso en tu teléfono" : "Elige en tu teléfono, contando de izquierda a derecha" });
  const elegidos = await Promise.all(js.map(async (j) => {
    const v = await p.pedir(j, {
      titulo: "¿En qué vaso está?", cols: N, gigante: p.infantil, botones: pos.map((_, i) => ({ v: i, t: p.infantil ? "🥤" : String(i + 1) })),
    }, MS, { v: pos[bola], acierto: 0.5, demora: [1500, 5000] });
    estados[j.id] = "✋";
    pinta({ fin });
    return v;
  }));
  js.forEach((j, i) => (estados[j.id] = `${p.infantil ? "" : elegidos[i] === null ? "–" : elegidos[i] + 1} ${elegidos[i] === pos[bola] ? "✅" : "❌"}`));
  pinta({ abre: true });
  await p.io.pausa(4000);
  return elegidos.map((v) => (v === pos[bola] ? 1 : 0));
}

async function bomba(p, js) {
  const CAJAS = 8;
  const puntos = js.map(() => 1);
  let vivos = js.map((_, i) => i);
  let turno = 0;
  while (vivos.length > 1) {
    const mala = p.azar(0, CAJAS - 1);
    const abiertas = new Set();
    let perdio = null;
    while (perdio === null) {
      const i = vivos[turno % vivos.length], j = js[i];
      const estados = Object.fromEntries(js.map((x, n) => [x.id, vivos.includes(n) ? "🙂" : "💥"]));
      const celdas = Array.from({ length: CAJAS }, (_, n) => (abiertas.has(n) ? { t: "✔️", c: "bien" } : { t: "🎁" }));
      p.io.escena({ titulo: `Abre ${p.quien(j)}`, cols: 4, grande: true, estados, celdas });
      const libres = celdas.flatMap((_, n) => (abiertas.has(n) ? [] : [n]));
      const v = (await p.pedir(j, {
        titulo: "Abre una caja", ayuda: "Una tiene la bomba", cols: 4, botones: celdas.map((c, n) => ({ v: n, t: c.t, c: c.c, off: abiertas.has(n) })),
      }, 12000)) ?? p.uno(libres);
      abiertas.add(v);
      if (v === mala) {
        perdio = i;
        celdas[v] = { t: "💣", c: "mal" };
        p.io.escena({ titulo: `¡BUM! Quedó fuera ${p.quien(j)}`, cols: 4, grande: true, estados: { ...estados, [j.id]: "💥" }, celdas });
        await p.io.pausa(2500);
      } else turno++;
    }
    puntos[perdio] = (js.length - vivos.length) / js.length;
    turno = turno % vivos.length;
    vivos = vivos.filter((i) => i !== perdio);
  }
  return puntos;
}

async function colores(p, js) {
  const COLORES = ["🔴", "🔵", "🟢", "🟡"], PARTE = p.infantil ? 2 : 3;
  const tope = js.length > 1 ? 10 : 6; // rondas: jugando solo, 6 ya es el premio completo
  const superadas = js.map(() => 0);
  const serie = Array.from({ length: PARTE - 1 }, () => p.azar(0, 3));
  let vivos = js.map((_, i) => i);
  for (let r = 0; r < tope && vivos.length && (r === 0 || js.length === 1 || vivos.length > 1); r++) {
    serie.push(p.azar(0, 3));
    const estados = Object.fromEntries(js.map((j, i) => [j.id, vivos.includes(i) ? "🙂" : "💥"]));
    const pinta = (mas, luz) => p.io.escena({
      titulo: `${serie.length} colores`, cols: 2, grande: true, estados,
      celdas: COLORES.map((t, i) => ({ t, c: `c${i}${i === luz ? " luz" : ""}` })), ...mas,
    });
    pinta({ texto: "Mira bien…" });
    await p.io.pausa(1300);
    for (const c of serie) {
      pinta({ texto: "Mira bien…" }, c);
      await p.io.pausa(p.infantil ? 850 : Math.max(350, 650 - r * 35));
      pinta({ texto: "Mira bien…" });
      await p.io.pausa(180);
    }
    const ms = 6000 + serie.length * 1500, fin = Date.now() + ms;
    const pide = { texto: "¡Repítelos en tu teléfono!", fin };
    p.voz("¡Ahora tú!");
    pinta(pide);
    const bien = await Promise.all(vivos.map(async (i) => {
      const v = await p.pedir(js[i], {
        titulo: "Repite los colores", cols: 2, largo: serie.length, botones: COLORES.map((t, n) => ({ v: n, t, c: "c" + n })),
      }, ms, { v: [...serie], acierto: 0.85, demora: [2000, 5000] });
      estados[js[i].id] = "✋";
      pinta(pide);
      return !!v && serie.every((c, n) => c === v[n]);
    }));
    vivos.forEach((i, n) => {
      if (bien[n]) superadas[i]++;
      estados[js[i].id] = bien[n] ? "✅" : "💥";
    });
    vivos = vivos.filter((_, n) => bien[n]);
    pinta({ texto: "Era " + serie.map((c) => COLORES[c]).join(" ") });
    await p.io.pausa(2800);
  }
  return superadas.map((n) => n / tope);
}

// El telefono mide su propia reaccion: asi la demora de la red no decide quien gana.
async function reflejos(p, js) {
  const VUELTAS = 3;
  const puntos = js.map(() => 0);
  for (let k = 1; k <= VUELTAS; k++) {
    const espera = p.azar(2000, 6000), estados = {};
    const pinta = (texto) => p.io.escena({ icono: "🚦", titulo: `Vuelta ${k} de ${VUELTAS}`, texto, estados });
    pinta("Toca el teléfono apenas se ponga verde.\n¡No te adelantes!");
    const tiempos = await Promise.all(js.map((j) => p.pedir(j, { titulo: "Toca cuando se ponga verde", cols: 1, reflejo: espera, botones: [] },
      espera + 5000, { v: () => p.azar(300, 700), acierto: 1, demora: [espera + 300, espera + 700] })));
    tiempos.forEach((t, i) => {
      puntos[i] += t === null || t < 0 ? 0 : Math.max(0.05, 1 - t / 1000) / VUELTAS;
      estados[js[i].id] = t === null ? "😴" : t < 0 ? "¡Muy pronto!" : `${(t / 1000).toFixed(2)} s`;
    });
    pinta("");
    await p.io.pausa(2800);
  }
  return puntos;
}

const parejo = (s) => s.normalize("NFD").replace(/[^\p{L}\p{N}]/gu, "").toLowerCase();

async function mentiroso(p, js) {
  const q = p.banco.mentira(p), ESCRIBIR = 60000, VOTAR = 30000;
  let fin = Date.now() + ESCRIBIR, estados = {};
  const pinta = (mas) => p.io.escena({ titulo: q.pregunta, estados, ...mas });
  const falsas = p.baraja(q.falsas);
  pinta({ fin, texto: "Inventa en tu teléfono una respuesta falsa que parezca verdad" });
  const textos = await Promise.all(js.map(async (j) => {
    const v = await p.pedir(j, { titulo: q.pregunta, ayuda: "Inventa una mentira creíble", cols: 1, entrada: { tipo: "texto", max: 30 }, botones: [] },
      ESCRIBIR, { v: () => falsas.pop(), acierto: 1, demora: [4000, 9000] });
    estados[j.id] = "✍️";
    pinta({ fin, texto: "Inventa en tu teléfono una respuesta falsa que parezca verdad" });
    return v;
  }));
  // Dos mentiras iguales son una sola opcion con dos autores; escribir la verdad no cuenta como mentira.
  const ops = [{ t: q.verdad, de: [], ok: true }];
  textos.forEach((t, i) => {
    if (!t || !parejo(t)) return;
    const igual = ops.find((o) => parejo(o.t) === parejo(t));
    if (igual) igual.de.push(i);
    else ops.push({ t, de: [i] });
  });
  while (ops.length < 4 && falsas.length) {
    const t = falsas.pop();
    if (!ops.some((o) => parejo(o.t) === parejo(t))) ops.push({ t, de: [] });
  }
  const todas = p.baraja(ops), buena = todas.findIndex((o) => o.ok);
  fin = Date.now() + VOTAR;
  estados = {};
  const celdas = todas.map((o) => ({ t: o.t }));
  const pide = { fin, cols: 2, celdas, texto: "¿Cuál es la verdadera?" };
  pinta(pide);
  const votos = await Promise.all(js.map(async (j, i) => {
    const v = await p.pedir(j, {
      titulo: "¿Cuál es la verdadera?", ayuda: q.pregunta, cols: 1,
      botones: todas.flatMap((o, n) => (!o.ok && o.de.includes(i) ? [] : [{ v: n, t: o.t }])),
    }, VOTAR, { v: buena, acierto: 0.35, demora: [3000, 8000] });
    estados[j.id] = "✋";
    pinta(pide);
    return v;
  }));
  const puntos = js.map((_, i) => (votos[i] === buena ? 2 : 0)
    + votos.filter((v, k) => k !== i && v !== null && !todas[v].ok && todas[v].de.includes(i)).length);
  js.forEach((j, i) => (estados[j.id] = `${votos[i] === buena ? "✅" : "❌"} ${puntos[i]}`));
  pinta({
    cols: 2, texto: "2 puntos por acertar y 1 por cada uno que engañaste",
    celdas: todas.map((o, n) => {
      const cayeron = votos.flatMap((v, i) => (v === n ? [js[i].ficha] : [])).join("");
      const autor = o.ok ? "La verdad" : o.de.length ? "Inventó " + o.de.map((i) => js[i].nombre).join(" y ") : "Inventó la máquina";
      return { t: o.t, d: `${autor}${cayeron ? " · votó " + cayeron : ""}`, c: o.ok ? "bien" : "" };
    }),
  });
  await p.io.pausa(9000);
  return puntos.map((n) => n / (js.length + 1));
}

async function masomenos(p, js) {
  const { pregunta: titulo, n } = p.banco.numero(p), MS = 30000, fin = Date.now() + MS, estados = {};
  const pinta = (mas) => p.io.escena({ titulo, estados, ...mas });
  pinta({ fin, texto: "Escribe un número en tu teléfono. Gana el más cercano" });
  const v = await Promise.all(js.map(async (j) => {
    const x = await p.pedir(j, { titulo, cols: 1, entrada: { tipo: "numero", max: 9 }, botones: [] }, MS,
      { v: () => Math.round(n * (n > 1400 && n < 2100 ? p.azar(97, 103) : p.azar(60, 140)) / 100), acierto: 1, demora: [4000, 9000] });
    estados[j.id] = "✋";
    pinta({ fin, texto: "Escribe un número en tu teléfono. Gana el más cercano" });
    return x;
  }));
  const num = (x) => x.toLocaleString("es-CL", { useGrouping: !(titulo.includes("año") && x < 2100) });
  js.forEach((j, i) => (estados[j.id] = v[i] === null ? "–" : num(v[i])));
  pinta({ cols: 1, grande: true, celdas: [{ t: num(n), c: "bien" }] });
  await p.io.pausa(5000);
  const lejos = v.map((x) => (x === null ? Infinity : Math.abs(x - n)));
  return lejos.map((d) => (d === Infinity ? 0 : (1 + lejos.filter((o) => o > d).length) / js.length));
}

async function mayoria(p, js) {
  const VUELTAS = 3, MS = 15000;
  const puntos = js.map(() => 0);
  for (let k = 0; k < VUELTAS; k++) {
    const { ops } = p.banco.dilema(p), fin = Date.now() + MS, estados = {};
    const pinta = (mas) => p.io.escena({ titulo: "¿Qué elegirá la mayoría?", cols: 2, grande: true, estados, celdas: ops.map((t) => ({ t })), ...mas });
    pinta({ fin });
    const v = await Promise.all(js.map(async (j) => {
      const x = await p.pedir(j, { titulo: "¿Qué elegirá la mayoría?", cols: 1, botones: ops.map((t, i) => ({ v: i, t })) }, MS, { demora: [1500, 5000] });
      estados[j.id] = "✋";
      pinta({ fin });
      return x;
    }));
    const votos = [0, 1].map((o) => v.filter((x) => x === o).length);
    v.forEach((x, i) => {
      if (x !== null) puntos[i] += votos[x] > votos[1 - x] ? 1 : votos[x] === votos[1 - x] ? 0.5 : 0;
      estados[js[i].id] = x === null ? "–" : ops[x];
    });
    pinta({
      texto: votos[0] === votos[1] ? "¡Empate! Medio punto" : "",
      celdas: ops.map((t, i) => ({ t, d: `${votos[i]} ${votos[i] === 1 ? "voto" : "votos"}`, c: votos[i] > votos[1 - i] ? "bien" : "" })),
    });
    await p.io.pausa(3200);
  }
  return puntos.map((n) => n / VUELTAS);
}

async function cuantos(p, js) {
  const VUELTAS = 2, MS = 12000;
  const puntos = js.map(() => 0);
  for (let k = 0; k < VUELTAS; k++) {
    const tipos = p.baraja(EMOJIS).slice(0, 4), cual = tipos[0], n = p.azar(5, 10), estados = {};
    const todos = p.baraja([...Array(n).fill(cual), ...Array.from({ length: 27 - n }, () => p.uno(tipos.slice(1)))]);
    const dibujos = (marca) => todos.map((t) => ({ t, c: marca && t === cual ? "bien" : "" }));
    p.io.escena({ titulo: "¡Cuenta rápido!", cols: 9, celdas: dibujos(), grande: true });
    await p.io.pausa(4500);
    const fin = Date.now() + MS, desde = n - p.azar(0, 4);
    const pinta = (mas) => p.io.escena({ titulo: `¿Cuántos ${cual} había?`, estados, ...mas });
    pinta({ fin, icono: cual });
    const v = await Promise.all(js.map(async (j) => {
      const x = await p.pedir(j, {
        titulo: `¿Cuántos ${cual} había?`, cols: 5, botones: [0, 1, 2, 3, 4].map((i) => ({ v: desde + i, t: String(desde + i) })),
      }, MS, { v: n, acierto: 0.4, demora: [2000, 6000] });
      estados[j.id] = "✋";
      pinta({ fin, icono: cual });
      return x;
    }));
    v.forEach((x, i) => {
      const falla = x === null ? 9 : Math.abs(x - n);
      puntos[i] += falla === 0 ? 1 : falla === 1 ? 0.4 : 0;
      estados[js[i].id] = `${x ?? "–"} ${falla === 0 ? "✅" : "❌"}`;
    });
    pinta({ titulo: `Había ${n}`, cols: 9, grande: true, celdas: dibujos(true) });
    await p.io.pausa(4000);
  }
  return puntos.map((n) => n / VUELTAS);
}

function engano(p, js) {
  const NOMBRES = ["Rojo", "Azul", "Verde", "Amarillo"];
  const tablas = Array.from({ length: 8 }, () => {
    const [dice, tinta] = p.baraja([0, 1, 2, 3]);
    return { dice, tinta };
  });
  return carrera(p, js, {
    titulo: "El color engañoso", tablas, ms: 40000,
    responder: async (j, t, cual, fin) => {
      const v = await p.pedir(j, {
        titulo: NOMBRES[t.dice].toUpperCase(), tinta: t.tinta, ayuda: `¿De qué color está escrito? · ${cual}`, cols: 2,
        botones: NOMBRES.map((x, i) => ({ v: i, t: x })),
      }, fin - Date.now(), { v: t.tinta, acierto: 0.8, demora: [1500, 3200] });
      return v === null ? null : v === t.tinta;
    },
  });
}

async function globo(p, js) {
  const TOPE = 10, MS = 9000;
  const puntos = js.map(() => 0);
  let dentro = js.map((_, i) => i), n = 1;
  const estados = () => Object.fromEntries(js.map((j, i) => [j.id, dentro.includes(i) ? "🎈 sigue" : `✋ guardó ${puntos[i]}`]));
  while (dentro.length && n < TOPE) {
    const fin = Date.now() + MS;
    p.io.escena({ icono: "🎈", tam: 3 + n * 0.6, titulo: `El globo vale ${n} ${n === 1 ? "punto" : "puntos"}`, texto: "Infla para sumar 1 más, o plántate y guarda los puntos.\nSi revienta, el que siga inflando queda en 0", fin, estados: estados() });
    const v = await Promise.all(dentro.map((i) => p.pedir(js[i], {
      titulo: `El globo vale ${n} ${n === 1 ? "punto" : "puntos"}`, ayuda: "Si revienta y sigues inflando, quedas en 0", cols: 1,
      botones: [{ v: "inflar", t: "🎈 Inflar", d: `Por ${n + 1} puntos, si no revienta`, c: "principal" }, { v: "plantar", t: "✋ Plantarme", d: `Guardo ${n} y dejo de jugar` }],
    }, MS, { v: p.azar(2, 7) > n ? "inflar" : "plantar", acierto: 1, demora: [1000, 3500] })));
    const siguen = dentro.filter((_, k) => v[k] === "inflar");
    dentro.forEach((i) => { if (!siguen.includes(i)) puntos[i] = n; });
    dentro = siguen;
    if (!dentro.length) break;
    if (n > 1 && Math.random() < 0.06 + n * 0.035) { // la primera inflada siempre aguanta
      p.io.escena({ icono: "💥", tam: 9, titulo: "¡Reventó!", texto: "Los que seguían inflando quedan en 0", estados: { ...estados(), ...Object.fromEntries(dentro.map((i) => [js[i].id, "💥 0"])) } });
      await p.io.pausa(3000);
      return puntos.map((x) => x / TOPE);
    }
    n++;
    p.io.escena({ icono: "🎈", tam: 3 + n * 0.6, titulo: "¡Aguantó!", texto: `Ahora vale ${n}`, estados: estados() });
    await p.io.pausa(1800);
  }
  dentro.forEach((i) => (puntos[i] = n));
  dentro = [];
  p.io.escena({ icono: "🎈", tam: 3 + n * 0.6, titulo: "¡Nadie más infla!", estados: estados() });
  await p.io.pausa(2500);
  return puntos.map((x) => x / TOPE);
}

async function foto(p, js) {
  const VUELTAS = 2, MS = 16000;
  const puntos = js.map(() => 0);
  for (let k = 0; k < VUELTAS; k++) {
    const ops = p.baraja(EMOJIS).slice(0, 8), buena = p.azar(0, 7), desde = Date.now(), fin = desde + MS, estados = {};
    const pinta = () => p.io.escena({ titulo: "¿Qué es?", foto: { t: ops[buena], desde, ms: MS }, texto: "Mientras antes aciertes, más ganas. Hay un solo intento", fin, estados });
    pinta();
    const r = await Promise.all(js.map(async (j) => {
      const v = await p.pedir(j, { titulo: "¿Qué es?", ayuda: "Un solo intento", cols: 4, botones: ops.map((t, i) => ({ v: i, t })) },
        MS, { v: buena, acierto: 0.75, demora: [6000, 12000] });
      const queda = fin - Date.now();
      estados[j.id] = "✋";
      pinta();
      return v === buena ? rapidez(queda, MS) : 0;
    }));
    r.forEach((x, i) => { puntos[i] += x / VUELTAS; estados[js[i].id] = x ? "✅" : "❌"; });
    p.io.escena({ icono: ops[buena], tam: 9, estados });
    await p.io.pausa(2800);
  }
  return puntos;
}

export const JUEGOS = {
  pregunta: { icono: "⚡", nombre: "Pregunta relámpago", que: "acierta y sé el más rápido", jugar: pregunta },
  ordenar: { icono: "📏", nombre: "A ordenar", que: "pon los cinco en su lugar", jugar: ordenar },
  intruso: { icono: "🕵️", nombre: "El intruso", que: "toca el que no pertenece", jugar: intruso },
  iguales: { icono: "👯", nombre: "Los iguales", que: "encuentra los dos idénticos", jugar: iguales },
  memorice: { icono: "🧠", nombre: "Memorice", que: "por turnos; si haces un par, sigues", jugar: memorice },
  vasos: { icono: "🥤", nombre: "¿Dónde quedó?", que: "no pierdas de vista la moneda", jugar: vasos },
  bomba: { icono: "💣", nombre: "La bomba", que: "abre cajas y no explotes", jugar: bomba },
  colores: { icono: "🎨", nombre: "Los colores", que: "repite la serie, que crece cada vez", jugar: colores },
  reflejos: { icono: "🚦", nombre: "Reflejos", que: "toca apenas se ponga verde", jugar: reflejos },
  mentiroso: { icono: "🤥", nombre: "El mentiroso", que: "inventa una mentira y descubre la verdad", jugar: mentiroso },
  masomenos: { icono: "📊", nombre: "Más o menos", que: "gana el número más cercano", jugar: masomenos },
  mayoria: { icono: "👥", nombre: "La mayoría", que: "elige lo mismo que los demás", jugar: mayoria },
  cuantos: { icono: "👀", nombre: "¿Cuántos hay?", que: "cuenta antes de que desaparezcan", jugar: cuantos },
  engano: { icono: "🌈", nombre: "El color engañoso", que: "toca el color de la letra, no lo que dice", jugar: engano },
  globo: { icono: "🎈", nombre: "El globo", que: "cada inflada suma 1 punto; si revienta, quedas en 0", jugar: globo },
  foto: { icono: "🔍", nombre: "Foto borrosa", que: "reconócela antes que los demás", jugar: foto },
};
export const PARA_TODOS = Object.keys(JUEGOS);
export const PARA_UNO = ["pregunta", "ordenar", "intruso", "iguales", "vasos", "colores", "reflejos", "cuantos", "engano", "globo", "foto"];
export const PARA_DUELO = ["pregunta", "intruso", "iguales", "bomba", "colores", "reflejos", "masomenos", "engano", "globo", "foto"];

// `vistas` es un Set con los id ya usados; `guardar` lo deja en el navegador.
export function crearBanco(preguntas, sets, vistas = new Set(), guardar = () => {}) {
  const sacar = (lista) => (p) => {
    let libres = lista.filter((x) => !vistas.has(x.id));
    if (!libres.length) {
      lista.forEach((x) => vistas.delete(x.id));
      libres = lista;
    }
    const x = p.uno(libres);
    vistas.add(x.id);
    guardar(vistas);
    return x;
  };
  const con = (clave, lista, arma = (x) => x) => sacar(lista.map((x, i) => ({ id: `${clave}-${i}`, ...arma(x) })));
  return {
    pregunta: sacar(preguntas), ordenar: sacar(sets),
    intruso: con("intruso", INTRUSOS), mentira: con("mentira", MENTIRAS),
    numero: con("numero", NUMEROS, ([pregunta, n]) => ({ pregunta, n })), dilema: con("dilema", DILEMAS, (ops) => ({ ops })),
  };
}
