// Mensajes entre la pantalla y los telefonos por tres servidores MQTT publicos a la vez: si uno falla, siguen los otros.
// No usa WebRTC: entre datos moviles y WiFi necesita un retransmisor, y los de PeerJS ya no existen.
// shortcut: son publicos y sin cifrar (viajan apodos y jugadas), usar un servidor propio si algun dia viaja algo privado.
// shiftr usa el puerto 443, que pasa por redes que bloquean los otros dos; su clave publica es public/public.
const SERVIDORES = [
  { url: "wss://public.cloud.shiftr.io/", clave: ["public", "public"] },
  { url: "wss://broker.emqx.io:8084/mqtt" },
  { url: "wss://broker.hivemq.com:8884/mqtt" },
];
const utf = new TextEncoder(), deUtf = new TextDecoder();

const texto = (s) => { const b = utf.encode(s); return [b.length >> 8, b.length & 255, ...b]; };

export function paquete(tipo, cuerpo) {
  const largo = [];
  let n = cuerpo.length;
  do { largo.push((n % 128) | (n > 127 ? 128 : 0)); n = Math.floor(n / 128); } while (n);
  return new Uint8Array([tipo, ...largo, ...cuerpo]);
}
export const publicacion = (tema, datos) => paquete(0x30, [...texto(tema), ...utf.encode(JSON.stringify(datos))]);

// Un mensaje de WebSocket puede traer varios paquetes o uno a medias: devuelve los completos y lo que sobra.
export function separar(b) {
  const listos = [];
  for (;;) {
    let i = 1, n = 0, peso = 1;
    while (i < b.length && b[i] & 128) { n += (b[i++] & 127) * peso; peso *= 128; }
    if (i >= b.length) break;
    n += b[i++] * peso;
    if (b.length < i + n) break;
    listos.push({ tipo: b[0] >> 4, cuerpo: b.slice(i, i + n) });
    b = b.slice(i + n);
  }
  return [listos, b];
}
export const leerPublicacion = (c) => JSON.parse(deUtf.decode(c.slice(2 + (c[0] << 8) + c[1])));

// yo: nombre propio dentro de la sala. alLlegar(de, mensaje). alCambiar(hayConexion).
export function abrirRed(sala, yo, alLlegar, alCambiar = () => {}) {
  const tema = (quien) => `willyparty-chlet43/${sala}/${quien}`;
  const ultimos = new Map(); // de -> numero del ultimo mensaje: lo repetido por otro servidor se descarta
  let serie = 0, cerrada = false;
  const lineas = SERVIDORES.map((s) => ({ ...s, ws: null, lista: false, oido: 0 }));

  function conectar(l) {
    if (l.ws) { l.ws.onclose = l.ws.onmessage = l.ws.onopen = null; l.ws.close(); }
    l.lista = false;
    l.oido = Date.now();
    const ws = (l.ws = new WebSocket(l.url, "mqtt"));
    ws.binaryType = "arraybuffer";
    let resto = new Uint8Array();
    ws.onopen = () => ws.send(paquete(0x10, [...texto("MQTT"), 4, l.clave ? 0xc2 : 2, 0, 60,
      ...texto("wp" + Math.random().toString(36).slice(2, 14)), ...(l.clave ?? []).flatMap(texto)]));
    ws.onclose = () => { l.lista = false; avisar(); };
    ws.onmessage = (e) => {
      l.oido = Date.now();
      let listos;
      [listos, resto] = separar(new Uint8Array([...resto, ...new Uint8Array(e.data)]));
      for (const { tipo, cuerpo } of listos) {
        if (tipo === 2 && cuerpo[1] === 0) ws.send(paquete(0x82, [0, 1, ...texto(tema(yo)), 0]));
        else if (tipo === 9) { l.lista = true; avisar(); }
        else if (tipo === 3) recibir(cuerpo);
      }
    };
  }
  function recibir(cuerpo) {
    let d;
    try { d = leerPublicacion(cuerpo); } catch { return; } // el canal es publico: puede llegar cualquier cosa
    if (typeof d?.de !== "string" || !(d.s > (ultimos.get(d.de) ?? 0)) || !d.m || typeof d.m !== "object") return;
    ultimos.set(d.de, d.s);
    alLlegar(d.de, d.m);
  }
  const avisar = () => alCambiar(lineas.some((l) => l.lista));

  const reloj = setInterval(() => lineas.forEach((l) => {
    const callada = Date.now() - l.oido;
    if (l.ws.readyState === 3 || callada > (l.lista ? 45000 : 10000)) conectar(l);
    else if (l.lista && callada > 15000) l.ws.send(paquete(0xc0, []));
  }), 3000);
  lineas.forEach(conectar);

  return {
    enviar(a, m) {
      serie = Math.max(serie + 1, Date.now());
      const p = publicacion(tema(a), { de: yo, s: serie, m });
      lineas.forEach((l) => l.lista && l.ws.readyState === 1 && l.ws.send(p));
    },
    reconectar: () => !cerrada && lineas.forEach(conectar),
    cerrar() {
      cerrada = true;
      clearInterval(reloj);
      lineas.forEach((l) => { l.ws.onclose = l.ws.onmessage = l.ws.onopen = null; l.ws.close(); });
    },
  };
}
