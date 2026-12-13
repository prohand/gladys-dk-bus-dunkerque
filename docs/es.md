# DK'Bus Dunkerque

Las próximas salidas en tiempo real de los autobuses **DK'Bus** (red de la Communauté urbaine de Dunkerque, Francia) en sus paradas, en Gladys: minutos hasta el próximo autobús, línea, destino, retraso, cancelaciones.

La integración lee los **datos abiertos en tiempo real** de DK'Bus (flujo SIRI publicado en el [punto de acceso nacional francés transport.data.gouv.fr](https://transport.data.gouv.fr/datasets/offre-de-transports-reseau-dk-bus-de-la-communaute-urbaine-de-dunkerque-gtfs)). Sin cuenta ni clave: Gladys solo necesita acceso a Internet.

## Instalación

1. En Gladys, abra **Integraciones** y luego la tienda de integraciones externas.
2. Busque **DK'Bus Dunkerque** y haga clic en **Instalar**.
3. Espere a que arranque el contenedor: la integración aparece en la lista.

## Configuración

Abra la pestaña **Configuración** de la integración.

1. **Encuentre el código de sus paradas.** Escriba un nombre de parada (p. ej. `Gare`) en el botón **Buscar una parada**: la integración responde con los códigos correspondientes y sus líneas, por ejemplo `GARE2A: DUNKERQUE GARE [C1, C2, C3, C4]`. Una parada tiene **un código por sentido** (`GARE2A` a un lado de la calle, `GARE2R` al otro): elija el del sentido que toma.
2. **Paradas a seguir**: indique los códigos separados por comas, por ejemplo `GARE2A, 110R1A`. Añada `:LÍNEA` para seguir una sola línea en esa parada: `GARE2A:C1`. Cada entrada se convierte en un dispositivo.
3. Ajuste si es necesario:
   - **Aviso «autobús en camino»**: el disparador de escena se activa cuando un autobús llega en este número de minutos (5 por defecto);
   - **Umbral de retraso**: retraso mínimo, en minutos, del disparador «Salida con retraso» (5 por defecto);
   - **Intervalo de actualización**: frecuencia de lectura de cada parada, en segundos (60 por defecto, un minuto como mínimo).
4. Guarde y haga clic en **Probar la conexión**: la integración comprueba el servidor en tiempo real y cada parada seguida (`código desconocido` señala una errata).

## Uso

Abra la pestaña **Descubrimiento**: cada parada seguida aparece ahí, añádala. Sus funcionalidades, actualizadas en cada refresco:

| Funcionalidad        | Contenido                                         |
| -------------------- | ------------------------------------------------- |
| Next departure       | minutos hasta la próxima salida que puede tomar   |
| Next line            | línea de esa salida (`C1`, `15`…)                 |
| Next destination     | su destino                                        |
| Next departure time  | su hora prevista (`07:03`), hora de Dunkerque     |
| Next departure delay | su retraso en minutos (negativo si va adelantada) |
| Following departure  | minutos hasta la salida siguiente                 |

Las salidas canceladas se ignoran para «próxima salida». Cuando ya no se anuncia ningún autobús (de noche), los textos muestran `-` y los minutos conservan su último valor.

## Escenas y paneles

**Disparadores de escena** (filtrables por parada):

- **Autobús en camino**: un autobús llega a la parada en el número de minutos configurado. Variables: nombre de la parada, línea, destino, minutos antes de la salida, hora prevista, retraso.
- **Salida con retraso**: una salida lleva al menos el retraso configurado. Variables: nombre de la parada, línea, destino, retraso, hora programada, hora prevista, minutos antes de la salida.
- **Salida cancelada**: una salida anunciada se cancela. Variables: nombre de la parada, línea, destino, hora programada.

Cada autobús activa cada evento una sola vez.

**Acción de escena** — **Obtener la próxima salida**: lee una parada seguida en directo y devuelve la próxima salida que aún puede tomar. Campos: la parada, una línea (opcional), el camino hasta la parada (se ignoran los autobuses que salen antes). Resultados: `found` (salida encontrada), línea, destino, minutos, hora prevista, retraso. Ejemplo: «a las 7:30 entre semana, si el próximo C1 lleva más de 5 minutos de retraso, enviarme un mensaje».

**Widget de panel** — **Próximas salidas**: elija una parada seguida en sus ajustes. Muestra los minutos hasta el próximo autobús (en directo), la lista de las próximas salidas con su retraso o cancelación, y un botón **Actualizar**.

## Ayuda

¿Una pregunta o un problema? Pregunte en el [foro de la comunidad Gladys](https://community.gladysassistant.com) o abra una issue en el [repositorio de GitHub](https://github.com/prohand/gladys-dk-bus-dunkerque/issues).

Esta integración no está publicada ni respaldada por DK'Bus ni por la Communauté urbaine de Dunkerque; los horarios proceden de sus datos abiertos, sin garantía.
