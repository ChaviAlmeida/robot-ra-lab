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

    function disconnect(message = 'Desconectado') {
        generation++;
        if (device && listener) device.removeEventListener('gattserverdisconnected', listener);
        if (device?.gatt.connected) device.gatt.disconnect();
        device = characteristic = listener = movement = pulse = undefined;
        pending = inflight = stopPending = false;
        lastWrite = -Infinity;
        onStatus('idle', message);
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
        onStatus('connecting', 'Selecciona el ESP32 en Chrome');
        try {
            if (!bluetooth?.requestDevice) throw new Error('Web Bluetooth requiere Chrome compatible y HTTPS');
            const selected = await bluetooth.requestDevice({ filters: [{ services: [SERVICE] }] });
            if (session !== generation) return;
            if (!canConnect()) throw new Error('Vuelve a abrir la página para conectar');
            device = selected;
            listener = () => disconnect('Conexión BLE perdida');
            device.addEventListener('gattserverdisconnected', listener);
            const server = await device.gatt.connect();
            if (session !== generation) {
                if (server.connected) server.disconnect();
                return;
            }
            const service = await server.getPrimaryService(SERVICE);
            const target = await service.getCharacteristic(COMMAND);
            if (session !== generation) return;
            await write(target, 'STOP');
            if (session !== generation) return;
            if (!canConnect()) throw new Error('Página oculta');
            characteristic = target;
            pending = false;
            onStatus('connected', 'Conectado a ' + (device.name || 'ESP32'));
        } catch (error) {
            if (session === generation) disconnect('BLE: ' + error.message);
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
            if (session === generation) disconnect('Error BLE: ' + error.message);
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
