# Informe de pruebas de Robot RA Lab v0.1

Verificación realizada el 4 de diciembre de 2026. La aplicación genera comandos locales para un robot móvil educativo. La parada es lógica. La parada física requerirá un watchdog independiente en el firmware del ESP32.

## Archivos y arquitectura

| Archivos | Responsabilidad |
| --- | --- |
| `index.html`, `css/style.css` | Interfaz en español, cámara, controles, registro, diagnóstico y maquetación de impresión. |
| `js/app.js`, `js/ui.js` | Ciclo de vida de la aplicación y presentación de estados, controles y tarjetas. |
| `js/camera.js`, `js/recognition.js` | Permisos, video, desconexión y análisis de píxeles de fotogramas nuevos. |
| `js/cards.mjs` | Catálogo único para detector, botones y tarjetas imprimibles. |
| `js/safety.js`, `js/commands.js` | Arbitraje y emisión de comandos, tolerancia de pérdida, parada ante fallos y acciones puntuales. |
| `js/manual.js`, `js/events.js` | Entradas por puntero y teclado, y registro local de hasta 100 eventos por sesión. |
| `vendor/cv.js`, `vendor/aruco.js`, `vendor/LICENSE.txt` | Copia de js-aruco2 2.0.0 y su archivo de licencia incluido en la distribución. |
| `package.json`, `scripts/serve.mjs`, `tests/safety.test.mjs`, `tests/recognition.test.mjs` | Comandos de desarrollo, servidor estático local y pruebas automatizadas. |
| `js/test.html`, `README.md`, `INFORME_PRUEBAS_V0.1.md` | Acceso al diagnóstico, instrucciones e informe actualizado. |

Se revisó el informe previo y el código existente. La interfaz dejó de cargar la simulación con Hiro y el diagnóstico enlaza a las pruebas actuales. Los archivos auxiliares y copias preexistentes que no usa la aplicación siguen en el directorio de trabajo.

## Reconocimiento y seguridad

Se eligió js-aruco2 2.0.0 por su detector y generador vectorial en JavaScript, compatibles con Canvas y alojamiento estático. Los dos scripts se sirven con el sitio. El catálogo usa el diccionario `ARUCO_MIP_36h12` y los IDs numéricos 0 a 6 para `FWD`, `BACK`, `LEFT`, `RIGHT`, `STOP`, `GRIP_OPEN` y `GRIP_CLOSE`, respectivamente. La misma definición genera las tarjetas SVG. El lado negro de cada marcador impreso mide aproximadamente 56 mm al 100 %. [Código y documentación de js-aruco2](https://github.com/damianofalcioni/js-aruco2)

- El movimiento de cámara se sostiene con detecciones recientes. El plazo de pérdida es de 200 ms desde el último reconocimiento válido y el temporizador se consulta cada 25 ms. Si faltan fotogramas durante 350 ms, la sesión se cierra. Los tiempos efectivos dependen de la planificación del navegador.
- La tarjeta STOP prevalece sobre el resto y conserva su prioridad durante el margen de 200 ms si deja de reconocerse. Dos IDs distintos restantes generan STOP por conflicto. Un botón de movimiento y una tarjeta con órdenes distintas también generan STOP. Una tarjeta válida puede volver a gobernar con un fotograma posterior a la liberación del botón manual.
- STOP manual deja el control enclavado hasta pulsar **Reanudar tras STOP manual**. Cambiar de pestaña o de aplicación, abrir la vista de impresión, reiniciar o perder la cámara produce una parada lógica. Tras ocultar la página hay que volver a activar la cámara.
- Cada gripper emite un evento por entrada válida y su estado se muestra durante un máximo de 500 ms. Para rearmarlo, el detector debe observar una ausencia de al menos 200 ms. Si entra durante un conflicto se requiere retirar la tarjeta y presentarla otra vez.

## Pruebas ejecutadas

| Verificación | Resultado observado |
| --- | --- |
| `npm.cmd test` con Node.js 22.23.2 | 30 aprobadas, 0 fallidas. La lógica cubrió los siete comandos, STOP inicial, pérdida de tarjeta y fotogramas, prioridad de STOP, conflictos, pulsos del gripper, liberación manual, visibilidad, errores y reinicio. |
| Detector ArUco real con imágenes rasterizadas de los SVG | Leyó los siete IDs, distinguió múltiples marcadores, descartó un ID ajeno al catálogo y devolvió ninguna detección ante fondo blanco. |
| `node --check` y `git diff --check` | Sin errores en los módulos activos ni en la comprobación del diff de Git. |
| HTTP local desde la raíz | Raíz y 13 recursos o rutas respondieron con HTTP 200 y tipo MIME esperado. |
| Chrome de escritorio en modo headless | Siete botones y siete imágenes cargados, estado inicial STOP, movimiento por teclado y puntero, parada al soltar, pulso de gripper, STOP manual enclavado y reanudación. Se comprobó un ancho emulado de 390 px sin desplazamiento horizontal y se generó un PDF válido. |
| Cloudflare Pages por HTTPS, consulta de solo lectura | La raíz respondió 200 con la página anterior. Las rutas de CSS, módulo principal y detector devolvieron HTML de la aplicación anterior, por lo que los recursos v0.1 siguen pendientes de validar tras publicar. Un HTTP 200 con HTML puede ser la respuesta de respaldo para un recurso ausente. [Comportamiento de rutas de Cloudflare Pages](https://developers.cloudflare.com/pages/configuration/serving-pages/) |

Las verificaciones anteriores se hicieron con imágenes digitales y Chrome de escritorio sin cámara física. Quedan pendientes el permiso real, la lectura de tarjetas impresas bajo distintas luces y distancias, y Android Chrome mediante HTTPS. El sitio requiere un navegador moderno con Canvas, `getUserMedia` y `requestVideoFrameCallback`. Los fotogramas se procesan en el navegador. Esta fase no incluye BLE, firmware ni envío de comandos al ESP32.

## Ejecutar localmente

Con Node.js 22 y PowerShell, desde la raíz de este repositorio:

```powershell
npm.cmd test
npm.cmd start
```

Abre [http://127.0.0.1:8000/](http://127.0.0.1:8000/). En macOS o Linux ejecuta `npm test` y `npm start`. El proyecto no requiere instalar paquetes ni compilar. El servidor local escucha en loopback.

## Prueba manual con cámara física

1. Imprime desde **Tarjetas imprimibles**, al 100 % en A4 o carta. Recorta por el contorno y deja intacto el margen blanco. Usa iluminación uniforme y presenta cada tarjeta de frente.
2. En Chrome de escritorio, pulsa **Activar o reiniciar** y concede permiso. Comprueba el video y los indicadores **Activa** y **Activo**. Bloquea el permiso desde el sitio y vuelve a activar para comprobar que queda en STOP y que el control manual sigue disponible.
3. Presenta una a una las siete tarjetas. Verifica que coincidan el ID reconocido, el comando del registro y el estado mostrado en pantalla. Mantén cada tarjeta de movimiento unos segundos y retírala para comprobar el STOP por pérdida.
4. Mientras una tarjeta de movimiento está visible, pulsa **STOP manual**. Comprueba que ninguna tarjeta de movimiento lo anula. Retira la tarjeta, pulsa **Reanudar tras STOP manual** y prueba un movimiento manual manteniendo pulsado el botón y soltándolo.
5. Mantén visible `GRIP_OPEN` y luego `GRIP_CLOSE` por separado. Debe haber un único evento por presentación, aunque se mantenga la tarjeta después de volver a STOP. Retírala durante al menos un segundo y preséntala otra vez para repetir la acción.
6. Presenta `FWD` con `LEFT`, luego `FWD` con `GRIP_OPEN`. Comprueba STOP por conflicto. Añade `STOP` y comprueba el motivo **Tarjeta STOP**.
7. Durante un movimiento, cambia de pestaña, desconecta la cámara y reinicia el reconocimiento en pruebas separadas. Comprueba un STOP en cada caso. Para una cámara USB también puedes retirar el cable.
8. Repite las pruebas en Chrome de escritorio con la versión publicada. En Android Chrome abre la URL HTTPS de esa misma versión, repite el permiso, verifica la cámara trasera y comprueba que el movimiento manual termina al levantar el dedo. Registra modelo, versión de Chrome y resultado.

## Publicación mediante GitHub y Cloudflare Pages

1. Ejecuta las pruebas y revisa `git status --short`. Prepara únicamente los archivos de la tabla y evita incluir copias y scripts auxiliares preexistentes. En PowerShell puedes preparar los archivos de la entrega con el siguiente comando.

   ```powershell
   git add -- index.html css/style.css js/app.js js/camera.js js/cards.mjs js/commands.js js/events.js js/manual.js js/recognition.js js/safety.js js/ui.js js/test.html vendor/aruco.js vendor/cv.js vendor/LICENSE.txt package.json scripts/serve.mjs tests/safety.test.mjs tests/recognition.test.mjs README.md INFORME_PRUEBAS_V0.1.md
   git diff --cached --check
   git commit -m "Implementar Robot RA Lab v0.1"
   ```

2. Si `main` es la rama productiva del proyecto Pages existente, ejecuta `git push origin main`. Si existe un flujo de revisión, sube la rama de trabajo, abre una solicitud de cambios y fusiónala en la rama productiva. Conserva la configuración existente. La salida web es el directorio que contiene `index.html`, `css/`, `js/` y `vendor/`. [Integración de GitHub](https://developers.cloudflare.com/pages/configuration/git-integration/github-integration/) · [Alojamiento de HTML estático](https://developers.cloudflare.com/pages/framework-guides/deploy-anything/)
3. Tras completarse el despliegue, abre [Robot RA Lab en Cloudflare Pages](https://robot-ra-lab.pages.dev/) y verifica que la raíz muestre la cámara y las siete tarjetas. Revisa en la pestaña Red que `/css/style.css` sea CSS y que `/js/app.js`, `/js/cards.mjs` y `/vendor/aruco.js` sean JavaScript. Completa las pruebas físicas anteriores.

La comprobación HTTPS de este informe corresponde al estado previo a publicar la v0.1.
