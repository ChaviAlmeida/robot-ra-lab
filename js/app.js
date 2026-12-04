import { createBle } from './ble.js';
import { createCamera } from './camera.js';
import { createEventLog } from './events.js';
import { bindManual } from './manual.js';
import { createRecognition } from './recognition.js';
import { createSafety } from './safety.js';
import { renderCards, renderControls, showCommand } from './ui.js';

const get = id => document.getElementById(id);
const log = createEventLog(get('eventLog'));
let ble;
const safety = createSafety({
    onEvent(event) {
        showCommand(get('commandDisplay'), get('securityText'), event);
        log(event);
        ble?.submit(event.command);
    },
});
const panel = get('manualControls');
renderControls(panel);
const clearManual = bindManual(panel, safety);
const video = get('video');
const camera = createCamera(video, message => disconnect('Error de cámara: ' + message));
const recognition = createRecognition(video, ids => {
    safety.frame(ids);
    get('cardName').textContent = safety.detected.join(', ') || 'Ninguna';
}, message => disconnect('Error de reconocimiento: ' + message));

let session = 0;

function cameraStatus(status, recognizing = false) {
    get('cameraStatusText').textContent = status;
    get('recognitionStatus').textContent = recognizing ? 'Activo' : 'Inactivo';
}

function disconnect(reason, alreadyStopped = false) {
    session++;
    recognition.stop();
    camera.stop();
    if (!alreadyStopped) safety.reset(reason);
    clearManual();
    get('cardName').textContent = 'Ninguna';
    get('cameraDiagnostic').textContent = reason;
    cameraStatus('Desconectada');
}

async function start() {
    if (document.hidden) return;
    disconnect('Reinicio del reconocimiento');
    const request = session;
    cameraStatus('Solicitando permiso');
    if (!await camera.start() || request !== session) return;
    try {
        recognition.start();
        safety.reset('Reconocimiento iniciado', true);
        cameraStatus('Activa', true);
        get('cameraDiagnostic').textContent = 'Permiso concedido y detector listo';
    } catch (error) {
        disconnect('Error de reconocimiento: ' + error.message);
    }
}

ble = createBle({
    bluetooth: navigator.bluetooth,
    canConnect: () => !document.hidden,
    onStatus(status, message) {
        const testing = status === 'connecting';
        const connected = status === 'connected';
        get('bleStatus').textContent = status === 'error' ? 'Prueba BLE fallida' : message;
        get('bleError').textContent = status === 'error' ? message : '';
        get('connectBle').disabled = testing || connected;
        get('disconnectBle').disabled = !testing && !connected;
        if (!testing) disconnect(connected ? 'Inicio de sesión BLE en STOP' : message);
    },
});
get('connectBle').addEventListener('click', () => void ble.connect());
get('disconnectBle').addEventListener('click', () => ble.disconnect('ESP32 desconectado'));

get('startCamera').addEventListener('click', start);
get('stopCamera').addEventListener('click', () => disconnect('Cámara desconectada por el usuario'));
get('resume').addEventListener('click', () => {
    safety.resume();
    get('resume').disabled = safety.stopped;
});
panel.querySelector('[data-command="STOP"]').addEventListener('click', () => {
    clearManual();
    get('resume').disabled = false;
});
document.addEventListener('visibilitychange', () => {
    safety.visibility(!document.hidden);
    if (document.hidden) {
        if (ble.connected) ble.disconnect('Página oculta: BLE desconectado');
        else disconnect('Página oculta o cambio de pantalla', true);
    }
});
window.addEventListener('pagehide', () => {
    if (!document.hidden) {
        safety.visibility(false);
        ble.disconnect('Salida de la página');
    }
});
window.addEventListener('pageshow', () => safety.visibility(!document.hidden));
window.addEventListener('blur', clearManual);
window.addEventListener('beforeprint', () => disconnect('Vista de impresión'));
get('printCards').addEventListener('click', () => window.print());

const cardsAvailable = renderCards(get('cardGrid'));
get('detectorDiagnostic').textContent = cardsAvailable ? 'js-aruco2 · ARUCO_MIP_36h12' : 'Biblioteca ArUco no disponible';
get('printCards').disabled = !cardsAvailable;
get('contextDiagnostic').textContent = window.isSecureContext ? 'Seguro' : 'Se requiere HTTPS o localhost';
get('cameraDiagnostic').textContent = navigator.mediaDevices?.getUserMedia
    ? 'Esperando activación' : 'API de cámara no disponible';

setInterval(() => {
    safety.tick();
    void ble.tick();
    if (get('recognitionStatus').textContent === 'Activo' && !safety.cameraRunning) {
        disconnect(safety.state.reason, true);
    }
}, 25);
