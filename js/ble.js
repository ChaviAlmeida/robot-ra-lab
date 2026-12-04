import { byId } from './cards.mjs';

export const SERVICE = 'eb57d37a-c87e-4d6a-ad40-71f4290f9763';
export const COMMAND = 'eb57d37b-c87e-4d6a-ad40-71f4290f9763';
const REFRESH_MS = 100;
const WRITE_TIMEOUT_MS = 250;

export function createBle({ bluetooth, onStatus, canConnect = () => true,
    now = () => performance.now() }) {
    const encoder = new TextEncoder();
    let generation = 0;
    let device;
    let characteristic;
    let listener;
    let pending = false;
    let inflight = false;
    let stopPending = false;
    let movement;
    let pulse;
    let lastWrite = -Infinity;

    function disconnect(message = 'Desconectado', status = 'idle') {
        generation++;
        if (device && listener) device.removeEventListener('gattserverdisconnected', listener);
        if (device?.gatt.connected) device.gatt.disconnect();
        device = characteristic = listener = movement = pulse = undefined;
        pending = inflight = stopPending = false;
        lastWrite = -Infinity;
        onStatus(status, message);
    }

    async function write(target, command) {
        let timer;
        try {
            await Promise.race([
                target.writeValueWithResponse(encoder.encode(command)),
                new Promise((_, reject) => {
                    timer = setTimeout(() => reject(new Error('El ESP32 no respondió a tiempo')), WRITE_TIMEOUT_MS);
                }),
            ]);
        } finally {
            clearTimeout(timer);
        }
    }

    async function connect() {
        if (pending || characteristic) return;
        const session = ++generation;
        pending = true;
        let stage = 'seleccionar el ESP32';
        onStatus('connecting', 'Selecciona el ESP32 en Chrome');
        try {
            if (!bluetooth?.requestDevice) throw new Error('Web Bluetooth requiere Chrome compatible y HTTPS');
            const selected = await bluetooth.requestDevice({ filters: [{ services: [SERVICE] }] });
            if (session !== generation) return;
            if (!canConnect()) throw new Error('Vuelve a abrir la página para conectar');
            stage = 'conectar y abrir el servicio BLE';
            onStatus('connecting', 'Conectando con ' + (selected.name || 'ESP32') + '…');
            device = selected;
            listener = () => disconnect('Conexión BLE perdida. Acerca el ESP32 y vuelve a probar.', 'error');
            device.addEventListener('gattserverdisconnected', listener);
            const server = await device.gatt.connect();
            if (session !== generation) {
                if (server.connected) server.disconnect();
                return;
            }
            const service = await server.getPrimaryService(SERVICE);
            const target = await service.getCharacteristic(COMMAND);
            if (session !== generation) return;
            stage = 'verificar el envío de STOP';
            onStatus('connecting', 'Probando el enlace con un comando STOP…');
            await write(target, 'STOP');
            if (session !== generation) return;
            if (!canConnect()) throw new Error('Página oculta');
            characteristic = target;
            pending = false;
            onStatus('connected', 'Prueba correcta: ' + (device.name || 'ESP32') + ' confirmó la escritura de STOP.');
        } catch (error) {
            if (session !== generation) return;
            if (error.name === 'NotFoundError' && !device) {
                disconnect('Chrome no seleccionó ningún ESP32. Comprueba que la placa esté encendida y Bluetooth activo, y vuelve a probar.', 'error');
                return;
            }
            disconnect('No se pudo ' + stage + '. ' + error.message, 'error');
        }
    }

    async function tick() {
        if (!characteristic || inflight) return;
        let command;
        if (stopPending) {
            stopPending = false;
            command = 'STOP';
        } else if (pulse) {
            command = pulse;
            pulse = undefined;
        } else if (movement && now() - lastWrite >= REFRESH_MS) {
            command = movement;
        }
        if (!command) return;
        const session = generation;
        inflight = true;
        lastWrite = now();
        try {
            await write(characteristic, command);
        } catch (error) {
            if (session === generation) disconnect('Error al enviar el comando por BLE. ' + error.message, 'error');
        } finally {
            if (session === generation) {
                inflight = false;
                if (stopPending || pulse) void tick();
            }
        }
    }

    function submit(command) {
        if (!characteristic) return;
        const kind = byId.get(command)?.kind;
        if (!kind || kind === 'stop') {
            movement = pulse = undefined;
            stopPending = true;
        } else if (kind === 'pulse') {
            movement = undefined;
            pulse = command;
        } else {
            if (movement !== command) lastWrite = -Infinity;
            movement = command;
            pulse = undefined;
        }
        void tick();
    }

    return { connect, disconnect, submit, tick, get connected() { return Boolean(characteristic); } };
}
