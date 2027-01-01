// Carrera infantil: sin dados, y solo "¿Quién es?" pide leer. Despues de cada juego el primero avanza 2 y el segundo 1.
import { Partida } from "./motor.js?v=8";
import { JUEGOS, rapidez } from "./juegos.js?v=8";
import { ANIMALES, EJEMPLOS, EJEMPLOS_INFANTIL } from "./tablas.js?v=8";

export const META = 10;
const VUELTAS = 3, MS = 20000;

// Una pista en la pantalla y cuatro animales en el telefono. `pista(a)` -> { escena, voz }
const adivina = (lista, pista) => async (p, js) => {
  const puntos = js.map(() => 0);
  for (const a of p.baraja(lista).slice(0, VUELTAS)) {
    const estados = {}, { escena, voz } = pista(a);
    const ops = p.baraja([a, ...p.baraja(lista.filter((x) => x !== a)).slice(0, 3)]);
    const fin = Date.now() + MS, pinta = () => p.io.escena({ ...escena, fin, estados });
    pinta();
    p.voz(voz);
    await Promise.all(js.map(async (j, i) => {
      const v = await p.pedir(j, { titulo: "¿Cuál es?", cols: 2, gigante: true, botones: ops.map((x) => ({ v: x.e, t: x.e })) }, MS);
      if (v === a.e) puntos[i] += rapidez(fin - Date.now(), MS) / VUELTAS;
      estados[j.id] = "✋";
      pinta();
      estados[j.id] = v === a.e ? "✅" : "❌";
    }));
    p.io.escena({ icono: a.e, tam: 9, titulo: a.nombre, estados });
    p.voz(`¡${a.nombre}!`);
    await p.io.pausa(3000);
  }
  return puntos;
};

async function juntar(p, js) {
  const HAY = 5, TOTAL = 12, RONDAS = 2;
  const puntos = js.map(() => 0);
  for (let k = 0; k < RONDAS; k++) {
    const [a, ...otros] = p.baraja(ANIMALES), estados = {};
    const celdas = p.baraja([...Array(HAY).fill(a.e), ...Array.from({ length: TOTAL - HAY }, () => p.uno(otros).e)]);
    const fin = Date.now() + MS, pinta = () => p.io.escena({ icono: a.e, tam: 9, titulo: `Toca los ${HAY}`, fin, estados });
    pinta();
    p.voz(`Busca: ${a.nombre}. Toca ${HAY}`);
    await Promise.all(js.map(async (j, i) => {
      const v = await p.pedir(j, {
        titulo: `Busca ${a.e}`, cols: 3, gigante: true, largo: HAY, unico: true, botones: celdas.map((t, n) => ({ v: n, t })),
      }, MS);
      const buenas = new Set((v ?? []).filter((n) => celdas[n] === a.e)).size;
      if (buenas) puntos[i] += (buenas / HAY) * rapidez(fin - Date.now(), MS) / RONDAS;
      estados[j.id] = `${buenas} ${a.e}`;
      pinta();
    }));
    await p.io.pausa(2500);
  }
  return puntos;
}

export const INFANTILES = {
  memorice: { ...JUEGOS.memorice, que: "busca los animales que son iguales" },
  vasos: { ...JUEGOS.vasos, nombre: "La moneda", que: "no pierdas de vista la moneda" },
  quien: {
    icono: "📖", nombre: "¿Quién es?", que: "lee la palabra y toca el animal",
    jugar: adivina(ANIMALES, (a) => ({ // la voz no dice el nombre hasta que todos respondan: es para practicar la lectura
      escena: { icono: "📖", cols: 1, grande: true, celdas: [{ t: a.nombre.toUpperCase() }] }, voz: "¿Qué dice aquí?",
    })),
  },
  sonidos: {
    icono: "🔊", nombre: "¿Quién suena así?", que: "escucha el sonido y toca el animal",
    jugar: adivina(ANIMALES.filter((a) => a.sonido), (a) => ({ escena: { icono: "🔊", titulo: `¡${a.sonido}!` }, voz: `${a.sonido}. ${a.sonido}` })),
  },
  sombra: {
    icono: "🌑", nombre: "La sombra", que: "mira la sombra y toca el animal",
    jugar: adivina(ANIMALES, (a) => ({ escena: { sombra: a.e, titulo: "¿De quién es esta sombra?" }, voz: "¿De quién es esta sombra?" })),
  },
  juntar: { icono: "🧺", nombre: "A juntar", que: "toca rápido todos los animales iguales al de la pantalla", jugar: juntar },
  colores: { ...JUEGOS.colores, que: "mira los colores y repítelos en orden" },
  reflejos: { ...JUEGOS.reflejos, nombre: "¡Verde!", que: "cuando el teléfono se ponga verde, tócalo rápido" },
};

export class Carrera extends Partida {
  constructor(o) {
    super(o);
    Object.assign(this, { infantil: true, juegos: INFANTILES, ejemplos: { ...EJEMPLOS, ...EJEMPLOS_INFANTIL } });
  }
  voz(texto) { this.io.voz(texto); }

  async jugar() {
    this.voz("¡Comienza la carrera!");
    await this.decir("🏁", "¡Comienza la carrera!", "El primero avanza 2 y el segundo avanza 1", 3500);
    while (!this.js.some((j) => j.pos >= META)) {
      const id = this.deBolsa("infantil", Object.keys(INFANTILES));
      this.voz(`${INFANTILES[id].nombre}. ${INFANTILES[id].que}`);
      await this.presentar(id, "Juegan todos");
      await this.avanzar(await INFANTILES[id].jugar(this, this.js));
    }
    const orden = [...this.js].sort((a, b) => b.pos - a.pos || b.ultimo - a.ultimo);
    // Los empatados comparten medalla.
    for (const j of orden) j.lugar = orden.findIndex((o) => o.pos === j.pos && o.ultimo === j.ultimo);
    const ganan = orden.filter((j) => j.lugar === 0).map((j) => j.nombre);
    const titulo = `¡${ganan.length > 1 ? "Ganaron" : "Ganó"} ${ganan.join(" y ")}!`;
    this.io.escena({ podio: orden, titulo });
    this.voz(titulo);
  }

  // Los empatados avanzan lo mismo. Si nadie acerto nada, todos avanzan 1: asi la carrera siempre termina.
  async avanzar(puntos) {
    const lugares = [...new Set(puntos)].sort((a, b) => b - a);
    const filas = this.js.map((j, i) => {
      const lugar = lugares.indexOf(puntos[i]), pasos = lugar === 0 && puntos[i] > 0 ? 2 : lugar < 2 ? 1 : 0;
      j.pos += pasos;
      j.ultimo = puntos[i];
      return [this.quien(j), pasos ? "👣".repeat(pasos) : "–", pasos];
    }).sort((a, b) => b[2] - a[2]).map((f) => f.slice(0, 2));
    const ganan = this.js.filter((_, i) => puntos[i] > 0 && puntos[i] === lugares[0]).map((j) => j.nombre);
    this.io.escena({ icono: "🏃", titulo: "¡A avanzar!", filas });
    this.io.pintar(this);
    this.voz(ganan.length ? `¡Muy bien, ${ganan.join(" y ")}!` : "¡Sigamos!");
    await this.io.pausa(4000);
  }
}
