# Banco BLE de Robot RA Lab

El sketch [RobotRALabBle.ino](./RobotRALabBle/RobotRALabBle.ino) actúa como periférico BLE y controla siete LED. Está escrito para una placa ESP32 de desarrollo con módulo ESP32-WROOM-32 y el paquete de placas **esp32 de Espressif Systems 3.3.x** para Arduino IDE. En una placa genérica selecciona **ESP32 Dev Module** y el puerto USB correspondiente. Carga el sketch antes de conectar desde la web.

| Comando | GPIO | Salida |
|---|---:|---|
| FWD | 25 | Avanzar |
| BACK | 26 | Retroceder |
| LEFT | 27 | Izquierda |
| RIGHT | 32 | Derecha |
| STOP | 33 | Detenido |
| GRIP_OPEN | 18 | Destello de apertura |
| GRIP_CLOSE | 19 | Destello de cierre |

Conecta cada GPIO al ánodo de su LED mediante una resistencia de 330 Ω y conecta cada cátodo a GND. Alimenta la placa de desarrollo por USB. El banco utiliza los GPIO únicamente para los LED.

## Prueba manual

1. Arranca el ESP32. El LED de STOP debe encenderse.
2. Abre [Robot RA Lab en Cloudflare Pages](https://robot-ra-lab.pages.dev/) en Chrome de Android. Activa Bluetooth, pulsa **Confirmar y probar conexión** y elige **ROBOT-01** en el selector de Chrome. Espera **Prueba correcta** antes de continuar. Si Chrome cancela la selección o el ESP32 no confirma la escritura de STOP, la página muestra el error y permite volver a probar.
3. Mantén pulsado cada botón de movimiento y suéltalo. Comprueba que solo un LED esté encendido y que vuelva a STOP al soltar. Pulsa los botones del gripper y comprueba un destello por pulsación.
4. Activa la cámara y prueba los siete marcadores. Retira el marcador de movimiento para comprobar la parada. Prueba STOP manual mientras sostienes una tarjeta de movimiento.
5. Mientras esté encendido un LED de movimiento, desactiva Bluetooth en Android. Verifica que el ESP32 vuelva a STOP por desconexión o al vencer el watchdog de 450 ms desde la última orden válida. Vuelve a conectar y confirma que comienza en STOP.

La web renueva las órdenes de movimiento cada 100 ms aproximadamente. El firmware muestra los pulsos del gripper durante 300 ms como máximo. Chrome confirma la escritura GATT. Los LED permiten confirmar la ejecución en el banco. El servicio de pruebas anuncia su UUID y permite escribir a un cliente BLE cercano sin autenticación adicional, por lo que debe usarse en el banco con LED.
