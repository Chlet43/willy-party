# Willy Party

Juego de tablero con minijuegos para 2 a 6 jugadores. El tablero va en una pantalla grande
y cada uno juega desde su teléfono.

**Jugar:** https://chlet43.github.io/willy-party/

## Cómo se juega

1. Abrir el enlace en el computador o la tele. Dejar esa ventana siempre a la vista: si queda
   oculta, el navegador la frena.
2. Cada jugador escanea el QR, pone su nombre y elige su ficha.
3. Por turnos tiran el dado, y después de cada turno hay un minijuego para todos.
   La primera vez que sale cada uno se muestra un ejemplo.
   Si son solo dos, se suma Robi 🤖, un jugador virtual.
4. Las monedas compran estrellas (20 cada una), y pasar por la meta regala una. **Gana quien tenga más estrellas**; si empatan,
   deciden las monedas.

Si un teléfono se corta, vuelve a entrar solo. Mientras tanto aparece 📵 y el juego sigue.
Recargar la pantalla grande sí pierde la partida.

## Modo infantil

En la sala se elige **🐄 Infantil** (o se abre directo con `?infantil`). Es una carrera de 10 pasos sin dados y la pantalla habla.
Solo "¿Quién es?" pide leer, y ahí la voz no dice el nombre hasta que todos respondan. Después de cada juego el primero avanza 2 y el segundo 1; los empatados avanzan lo mismo.

## Qué hay adentro

| Archivo | Para qué |
|---|---|
| `index.html` | La pantalla grande: sala, tablero y conexión con los teléfonos |
| `control.html` | El teléfono. Solo muestra botones; no conoce las respuestas |
| `motor.js` | Reglas: casillas, premios, estrellas, tienda y duelos |
| `juegos.js` | Los 16 minijuegos y las tablas de El intruso |
| `infantil.js` | La carrera infantil y sus juegos |
| `tablas.js` | Preguntas de El mentiroso, Más o menos y La mayoría, y el ejemplo de cada minijuego |
| `datos/` | Preguntas y listas para ordenar, copiadas del Jeopardy |
| `red.js` | Los mensajes entre la pantalla y los teléfonos |
| `lib/` | qrcode-generator 2.0.4, licencia MIT |

Los teléfonos y la pantalla se hablan por tres servidores MQTT públicos y gratuitos a la vez (shiftr.io,
EMQX y HiveMQ), así que pueden estar en redes distintas. Los mensajes no van cifrados: llevan solo el
apodo, la ficha y las jugadas.

Las preguntas ya usadas se guardan en el navegador de la pantalla grande. Cuando se acaban,
vuelven a empezar.

## Pruebas

    node prueba.mjs

Para probar en un solo computador: `python -m http.server 8790`, abrir `http://localhost:8790/`
y entrar desde otras pestañas con `control.html?yo=1#SALA`, `?yo=2#SALA`, etc.
