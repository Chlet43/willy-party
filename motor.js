// Reglas del tablero. No toca la pantalla ni la red: todo pasa por `io`, asi las
// pruebas juegan partidas completas con jugadores automaticos (ver prueba.mjs).
//
// io.pedir(id, vista, ms) -> lo que eligio el jugador en su telefono, o null si no alcanzo
// io.escena(e)            -> lo que se ve al centro de la pantalla
// io.pintar(partida)      -> cambio algo del tablero o del marcador
// io.pausa(ms)
import { JUEGOS, PARA_TODOS, PARA_UNO, PARA_DUELO } from "./juegos.js?v=7";
import { EJEMPLOS } from "./tablas.js?v=7";

export const CASILLAS = [..."SMCGRQMTAGDMCRMBQGTCAMDRGQCTMA"];
export const TIPOS = {
  S: ["🏁", "Meta"], M: ["🪙", "Monedas"], C: ["🎁", "Cofre"], A: ["⏩", "Avanza"],
  R: ["⏪", "Retrocede"], T: ["💀", "Trampa"], G: ["🎮", "Minijuego"],
  D: ["⚔️", "Duelo"], Q: ["❓", "Sorpresa"], B: ["🛒", "Tienda"],
};
export const PREMIOS = {
  doble: { icono: "🎲", nombre: "Dado doble", precio: 5, que: "Tiras dos dados y sumas" },
  eleccion: { icono: "🎯", nombre: "Dado a elección", precio: 8, que: "Eliges el número" },
  escudo: { icono: "🛡️", nombre: "Escudo", precio: 5, que: "Anula solo la próxima trampa o ataque" },
  iman: { icono: "🧲", nombre: "Imán", precio: 8, que: "Le robas hasta 10 monedas a un rival" },
  cascara: { icono: "🍌", nombre: "Cáscara", precio: 4, que: "La dejas donde estás; el que caiga ahí retrocede 3" },
  cambiazo: { icono: "🔄", nombre: "Cambiazo", precio: 10, que: "Cambias de lugar con un rival" },
};
export const PRECIO_ESTRELLA = 20;
export const MAX_PREMIOS = 3;
const N = CASILLAS.length;
const PAGO = [5, 3, 2, 1, 1, 1]; // hay un minijuego por turno: pagar mas infla las monedas
const PENSAR = 45000;

export class Partida {
  constructor({ jugadores, rondas, banco, io }) {
    Object.assign(this, { rondas, banco, io, ronda: 0, turno: null, cascaras: new Set() });
    this.js = this.baraja(jugadores).map((j) => ({
      ...j, pos: 0, monedas: 10, estrellas: 0, premios: [], dadoChico: false, atras: 0,
    }));
    this.bolsas = {};
    this.explicados = new Set();
    Object.assign(this, { juegos: JUEGOS, ejemplos: EJEMPLOS }); // la carrera infantil trae los suyos
    this.moverEstrella(0);
  }

  // ---- utiles ----
  voz() {} // solo habla la carrera infantil
  azar(a, b) { return a + Math.floor(Math.random() * (b - a + 1)); }
  uno(lista) { return lista[this.azar(0, lista.length - 1)]; }
  baraja(lista) {
    const r = [...lista];
    for (let i = r.length - 1; i > 0; i--) {
      const k = this.azar(0, i);
      [r[i], r[k]] = [r[k], r[i]];
    }
    return r;
  }
  // Saca de una bolsa barajada: no se repite un minijuego hasta que salgan todos.
  deBolsa(nombre, lista) {
    if (!this.bolsas[nombre]?.length) this.bolsas[nombre] = this.baraja(lista);
    return this.bolsas[nombre].pop();
  }
  async decir(icono, titulo, texto = "", ms = 2300) {
    this.io.pintar(this);
    this.io.escena({ icono, titulo, texto });
    await this.io.pausa(ms);
  }
  // El jugador virtual (j.bot) no tiene telefono: elige `v` con probabilidad `acierto` y, si no, al azar.
  async pedir(j, vista, ms = PENSAR, { v, acierto = 0.6, demora = [900, 1800] } = {}) {
    if (!j.bot) return this.io.pedir(j.id, vista, ms);
    await this.io.pausa(this.azar(...demora));
    if (v !== undefined && Math.random() < acierto) return typeof v === "function" ? v() : v;
    const alguna = () => this.uno(vista.botones.filter((b) => !b.off)).v;
    return vista.largo ? Array.from({ length: vista.largo }, alguna) : alguna();
  }
  quien(j) { return `${j.ficha} ${j.nombre}`; }
  rivales(j) { return this.js.filter((x) => x !== j); }
  async elegirRival(j, titulo, lista = this.rivales(j)) {
    const v = await this.pedir(j, {
      titulo, cols: 1, botones: lista.map((r) => ({ v: r.id, t: `${this.quien(r)} · 🪙${r.monedas}` })),
    });
    return lista.find((r) => r.id === v) ?? this.uno(lista);
  }
  ranking() {
    return [...this.js].sort((a, b) => b.estrellas - a.estrellas || b.monedas - a.monedas);
  }
  moverEstrella(desde) { this.estrella = (desde + this.azar(6, 14)) % N || 1; }

  // ---- partida ----
  async jugar() {
    for (this.ronda = 1; this.ronda <= this.rondas; this.ronda++) {
      const ultima = this.ronda === this.rondas;
      await this.decir(ultima ? "🔥" : "🎉", ultima ? "¡Última ronda!" : `Ronda ${this.ronda} de ${this.rondas}`);
      for (const j of this.js) {
        await this.turnoDe(j);
        this.turno = null;
        await this.minijuegoDeTodos();
      }
    }
    this.io.pintar(this);
    this.io.escena({ podio: this.ranking() });
  }

  async turnoDe(j) {
    this.turno = j;
    this.io.pintar(this);
    this.io.escena({ icono: j.ficha, titulo: `Le toca a ${j.nombre}`, texto: "Tira el dado desde tu teléfono" });
    let modo = "tirar";
    const usables = this.usables(j);
    const v = await this.pedir(j, {
      titulo: "¡Es tu turno!", cols: 1,
      ayuda: j.dadoChico ? "Caíste en una trampa: este dado llega solo hasta 3" : "",
      botones: [
        { v: "tirar", t: "🎲 Tirar el dado", c: "principal" },
        ...usables.map((p) => ({ v: p, t: `${PREMIOS[p].icono} Usar ${PREMIOS[p].nombre}`, d: PREMIOS[p].que })),
      ],
    });
    if (usables.includes(v)) {
      j.premios.splice(j.premios.indexOf(v), 1);
      if (v === "doble" || v === "eleccion") modo = v;
      else await this.usarPremio(j, v);
    }
    const pasos = await this.tirar(j, modo);
    await this.mover(j, pasos);
    await this.caer(j);
  }

  usables(j) {
    return [...new Set(j.premios)].filter((p) =>
      p === "escudo" ? false
      : p === "cascara" ? !this.cascaras.has(j.pos)
      : p === "iman" ? this.rivales(j).some((r) => r.monedas > 0)
      : true);
  }

  async usarPremio(j, p) {
    if (p === "cascara") {
      this.cascaras.add(j.pos);
      return this.decir("🍌", `${j.nombre} dejó una cáscara`, "El que caiga ahí retrocede 3");
    }
    const lista = p === "iman" ? this.rivales(j).filter((r) => r.monedas > 0) : undefined;
    const r = await this.elegirRival(j, p === "iman" ? "¿A quién le robas?" : "¿Con quién cambias de lugar?", lista);
    if (await this.seProtege(r)) return;
    if (p === "iman") {
      const n = Math.min(r.monedas, this.azar(5, 10));
      r.monedas -= n;
      j.monedas += n;
      return this.decir("🧲", `${j.nombre} le robó ${n} monedas a ${r.nombre}`);
    }
    this.cambiar(j, r);
    return this.decir("🔄", `¡${j.nombre} y ${r.nombre} cambiaron de lugar!`);
  }

  cambiar(j, r) {
    [j.pos, r.pos] = [r.pos, j.pos];
    [j.atras, r.atras] = [r.atras, j.atras];
  }

  async seProtege(j) {
    const i = j.premios.indexOf("escudo");
    if (i < 0) return false;
    j.premios.splice(i, 1);
    await this.decir("🛡️", `¡El escudo salvó a ${j.nombre}!`);
    return true;
  }

  async tirar(j, modo) {
    const tope = j.dadoChico ? 3 : 6;
    j.dadoChico = false;
    let dados;
    if (modo === "eleccion") {
      const v = await this.pedir(j, {
        titulo: "¿Cuánto avanzas?", cols: 3,
        botones: Array.from({ length: tope }, (_, i) => ({ v: i + 1, t: String(i + 1) })),
      });
      dados = [v ?? this.azar(1, tope)];
    } else dados = Array.from({ length: modo === "doble" ? 2 : 1 }, () => this.azar(1, tope));
    this.io.pintar(this);
    this.io.escena({ dados, titulo: j.nombre });
    await this.io.pausa(1900);
    return dados.reduce((a, b) => a + b, 0);
  }

  // La estrella se ofrece al pasar en cualquier sentido; la meta y la tienda, solo hacia adelante.
  async mover(j, pasos) {
    const s = Math.sign(pasos);
    for (let k = Math.abs(pasos); k > 0; k--) {
      j.pos = (j.pos + s + N) % N;
      this.io.pintar(this);
      await this.io.pausa(330);
      if (j.pos === 0 && s > 0) await this.meta(j);
      if (j.pos === N - 1 && s < 0) j.atras++;
      if (j.pos === this.estrella) await this.ofrecerEstrella(j);
      if (k > 1 && s > 0 && CASILLAS[j.pos] === "B") await this.tienda(j);
    }
  }

  // `atras`: veces que cruzo la meta retrocediendo. Volver a pasarla no regala otra estrella.
  async meta(j) {
    if (j.atras) { j.atras--; return; }
    j.estrellas++;
    j.monedas += 10;
    await this.decir("🏁", `¡${j.nombre} pasó por la meta!`, "Gana una ⭐ y 10 monedas", 3000);
  }

  async ofrecerEstrella(j) {
    if (j.monedas < PRECIO_ESTRELLA) {
      return this.decir("⭐", "¡Pasaste por la estrella!", `Cuesta ${PRECIO_ESTRELLA} y te faltan ${PRECIO_ESTRELLA - j.monedas}`);
    }
    this.io.escena({ icono: "⭐", titulo: `${j.nombre} llegó a la estrella`, texto: `Cuesta ${PRECIO_ESTRELLA} monedas` });
    const v = await this.pedir(j, {
      titulo: `¿Compras la estrella por ${PRECIO_ESTRELLA} monedas?`, cols: 1,
      botones: [{ v: "si", t: "⭐ ¡Comprar!", c: "principal" }, { v: "no", t: "Ahora no" }],
    }, PENSAR, { v: "si", acierto: 1 });
    if (v === "no") return; // si no alcanzo a responder se compra: es lo que casi siempre conviene
    j.monedas -= PRECIO_ESTRELLA;
    j.estrellas++;
    this.moverEstrella(j.pos);
    await this.decir("🌟", `¡Estrella para ${j.nombre}!`, "La estrella se fue a otra casilla", 3000);
  }

  async tienda(j) {
    const alcanza = Object.entries(PREMIOS).filter(([, p]) => p.precio <= j.monedas);
    if (j.premios.length >= MAX_PREMIOS || !alcanza.length) {
      return this.decir("🛒", "Tienda", alcanza.length ? `${j.nombre} ya no puede cargar más premios` : `A ${j.nombre} no le alcanza`, 1500);
    }
    this.io.escena({ icono: "🛒", titulo: `${j.nombre} está en la tienda` });
    const v = await this.pedir(j, {
      titulo: "Tienda", ayuda: `Tienes 🪙${j.monedas}`, cols: 1,
      botones: [
        ...alcanza.map(([id, p]) => ({ v: id, t: `${p.icono} ${p.nombre} · 🪙${p.precio}`, d: p.que })),
        { v: "no", t: "No comprar nada" },
      ],
    });
    if (!PREMIOS[v]) return;
    j.monedas -= PREMIOS[v].precio;
    j.premios.push(v);
    await this.decir(PREMIOS[v].icono, `${j.nombre} compró ${PREMIOS[v].nombre}`);
  }

  // `cadena`: moverse por una casilla activa la siguiente, pero una sola vez.
  async caer(j, cadena = false) {
    if (!cadena && this.cascaras.delete(j.pos)) {
      if (!(await this.seProtege(j))) {
        await this.decir("🍌", `¡${j.nombre} se resbaló!`, "Retrocede 3");
        await this.mover(j, -3);
        return this.caer(j, true);
      }
    }
    const tipo = CASILLAS[j.pos];
    if (tipo === "M") {
      const n = this.azar(3, 10);
      j.monedas += n;
      return this.decir("🪙", `${j.nombre} ganó ${n} monedas`);
    }
    if (tipo === "C") return this.cofre(j);
    if (tipo === "A" || tipo === "R") {
      const n = this.azar(2, 5);
      const va = tipo === "A";
      if (cadena) return this.decir(TIPOS[tipo][0], "¡Uf! Una cadena por turno", `${j.nombre} se queda aquí`, 1500);
      await this.decir(TIPOS[tipo][0], `${j.nombre} ${va ? "avanza" : "retrocede"} ${n}`);
      await this.mover(j, va ? n : -n);
      return this.caer(j, true);
    }
    if (tipo === "T") return this.trampa(j);
    if (tipo === "G") return this.minijuegoSolo(j);
    if (tipo === "D") return this.duelo(j);
    if (tipo === "Q") return this.sorpresa(j);
    if (tipo === "B") return this.tienda(j);
  }

  async cofre(j) {
    if (j.premios.length >= MAX_PREMIOS) {
      j.monedas += 5;
      return this.decir("🎁", "Mochila llena", `${j.nombre} recibe 5 monedas en vez del premio`);
    }
    const id = this.uno(Object.keys(PREMIOS));
    j.premios.push(id);
    return this.decir(PREMIOS[id].icono, `A ${j.nombre} le tocó ${PREMIOS[id].nombre}`, PREMIOS[id].que, 3000);
  }

  async trampa(j) {
    if (await this.seProtege(j)) return;
    const cual = this.uno(["monedas", "premio", "dado"]);
    if (cual === "dado") {
      j.dadoChico = true;
      return this.decir("💀", `¡Trampa! ${j.nombre} se torció el pie`, "Su próximo dado llega solo hasta 3");
    }
    if (cual === "premio" && j.premios.length) {
      const [id] = j.premios.splice(this.azar(0, j.premios.length - 1), 1);
      return this.decir("💀", `¡Trampa! ${j.nombre} perdió ${PREMIOS[id].nombre}`);
    }
    const n = Math.min(j.monedas, this.azar(4, 8));
    j.monedas -= n;
    return this.decir("💀", `¡Trampa! ${j.nombre} perdió ${n} monedas`);
  }

  async sorpresa(j) {
    const cual = this.uno(["cambio", "lluvia", "estrella"]);
    if (cual === "cambio") {
      const r = this.uno(this.rivales(j));
      this.cambiar(j, r);
      return this.decir("🌀", `¡${j.nombre} y ${r.nombre} cambiaron de lugar!`);
    }
    if (cual === "lluvia") {
      this.js.forEach((x) => (x.monedas += 5));
      return this.decir("🌧️", "¡Lluvia de monedas!", "5 para cada uno");
    }
    this.moverEstrella(this.estrella);
    return this.decir("💫", "¡La estrella se movió!");
  }

  // ---- minijuegos: cada uno devuelve un puntaje de 0 a 1 por jugador ----
  async presentar(id, texto) {
    const m = this.juegos[id];
    await this.decir(m.icono, m.nombre, `${texto} · ${m.que}`, 4200);
    if (this.explicados.has(id)) return;
    this.explicados.add(id);
    await this.ejemplo(id);
  }

  // La primera vez en la partida: el ejemplo se repite hasta que todos aprieten Entendido.
  async ejemplo(id) {
    const estados = {};
    let cuadro, listos = false;
    const pinta = () => this.io.escena({ ...cuadro, ejemplo: true, estados });
    const cuadros = this.ejemplos[id];
    [cuadro] = cuadros;
    const todos = Promise.all(this.js.map(async (j) => {
      await this.pedir(j, {
        titulo: this.juegos[id].nombre, ayuda: "Mira el ejemplo en la pantalla", cols: 1,
        botones: [{ v: "listo", t: "👍 Entendido", c: "principal" }],
      }, 40000, { v: "listo", acierto: 1 });
      estados[j.id] = "👍";
      pinta();
    })).then(() => (listos = true));
    for (let k = 0; !listos; k++) {
      cuadro = cuadros[k % cuadros.length];
      pinta();
      await Promise.race([todos, this.io.pausa(cuadro.dura ?? 4500)]);
    }
    await this.decir("🎮", "¡Ahora en serio!", "", 1500);
  }

  async minijuegoDeTodos() {
    const id = this.deBolsa("todos", PARA_TODOS);
    await this.presentar(id, "Juegan todos");
    const puntos = await JUEGOS[id].jugar(this, this.js);
    const filas = this.js.map((j, i) => {
      const lugar = puntos.filter((x) => x > puntos[i]).length;
      const gana = puntos[i] > 0 ? PAGO[lugar] : 0;
      j.monedas += gana;
      return { j, gana };
    }).sort((a, b) => b.gana - a.gana);
    this.io.pintar(this);
    this.io.escena({ icono: "🏆", titulo: "Resultado", filas: filas.map((f) => [this.quien(f.j), `+${f.gana} 🪙`]) });
    await this.io.pausa(4000);
  }

  async minijuegoSolo(j) {
    const id = this.deBolsa("uno", PARA_UNO);
    await this.presentar(id, `Juega ${j.nombre}`);
    const [p] = await JUEGOS[id].jugar(this, [j]);
    const n = Math.ceil(p * 10);
    j.monedas += n;
    await this.decir(n ? "🪙" : "😅", n ? `${j.nombre} ganó ${n} monedas` : `${j.nombre} no ganó nada`);
  }

  async duelo(j) {
    this.io.escena({ icono: "⚔️", titulo: `¡${j.nombre} abre un duelo!`, texto: "Está eligiendo rival" });
    const r = await this.elegirRival(j, "¿A quién desafías?");
    const apuesta = Math.min(10, j.monedas, r.monedas);
    const id = this.deBolsa("duelo", PARA_DUELO);
    await this.presentar(id, `${j.nombre} contra ${r.nombre}, por ${apuesta || 5} monedas`);
    const [a, b] = await JUEGOS[id].jugar(this, [j, r]);
    if (a === b) return this.decir("🤝", "¡Empate!", "Nadie pierde nada");
    const [gana, pierde] = a > b ? [j, r] : [r, j];
    pierde.monedas -= apuesta;
    gana.monedas += apuesta || 5; // sin monedas que apostar, paga la casa
    await this.decir("⚔️", `¡${gana.nombre} ganó el duelo!`, `Se lleva ${apuesta || 5} monedas`);
  }
}
