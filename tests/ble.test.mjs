import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { COMMAND, SERVICE, createBle } from '../js/ble.js';

function fixture() {
    let time = 0;
    let write = () => Promise.resolve();
    const writes = [];
    const states = [];
    const device = new EventTarget();
    const service = { async getCharacteristic(id) {
        assert.equal(id, COMMAND);
        return {
            writeValueWithResponse(bytes) {
                writes.push(new TextDecoder().decode(bytes));
                return write();
            },
        };
    } };
    device.gatt = {
        connected: false,
        async connect() { this.connected = true; return this; },
        async getPrimaryService(id) { assert.equal(id, SERVICE); return service; },
        disconnect() { this.connected = false; },
    };
    const ble = createBle({
        bluetooth: { async requestDevice(options) {
            assert.deepEqual(options, { filters: [{ services: [SERVICE] }] });
            return device;
        } },
        now: () => time,
        onStatus: (status, message) => states.push([status, message]),
    });
    return { ble, writes, states, device, advance: ms => { time += ms; }, setWrite: fn => { write = fn; } };
}

const flush = () => new Promise(resolve => setImmediate(resolve));

test('BLE inicia en STOP y solo renueva comandos de movimiento', async () => {
    const { ble, writes, advance } = fixture();
    ble.submit('FWD');
    await ble.connect();
    assert.deepEqual(writes, ['STOP']);
    ble.submit('FWD');
    await flush();
    advance(100);
    await ble.tick();
    ble.submit('GRIP_OPEN');
    await flush();
    advance(100);
    await ble.tick();
    assert.deepEqual(writes, ['STOP', 'FWD', 'FWD', 'GRIP_OPEN']);
});

test('STOP se escribe antes de otros comandos y descarta un pulso pendiente', async () => {
    const { ble, writes, setWrite } = fixture();
    await ble.connect();
    let release;
    setWrite(() => new Promise(resolve => { release = resolve; }));
    ble.submit('LEFT');
    const finishMovement = release;
    ble.submit('GRIP_CLOSE');
    ble.submit('STOP');
    ble.submit('BACK');
    setWrite(() => Promise.resolve());
    finishMovement();
    await flush();
    assert.deepEqual(writes, ['STOP', 'LEFT', 'STOP']);
});

test('una escritura fallida desconecta y descarta el movimiento anterior', async () => {
    const { ble, writes, device, setWrite, states } = fixture();
    await ble.connect();
    setWrite(() => Promise.reject(new Error('falló')));
    ble.submit('RIGHT');
    await flush();
    assert.equal(ble.connected, false);
    assert.equal(device.gatt.connected, false);
    assert.match(states.at(-1)[1], /falló/);
    setWrite(() => Promise.resolve());
    await ble.connect();
    await ble.tick();
    assert.deepEqual(writes, ['STOP', 'RIGHT', 'STOP']);
});

test('la desconexión del dispositivo cancela renovaciones', async () => {
    const { ble, device, writes, advance } = fixture();
    await ble.connect();
    ble.submit('BACK');
    await flush();
    device.gatt.disconnect();
    device.dispatchEvent(new Event('gattserverdisconnected'));
    advance(100);
    await ble.tick();
    assert.deepEqual(writes, ['STOP', 'BACK']);
});

test('la interfaz confirma el enlace después de la escritura inicial de STOP', async () => {
    const { ble, setWrite, states } = fixture();
    let finish;
    setWrite(() => new Promise(resolve => { finish = resolve; }));
    const connection = ble.connect();
    await flush();
    assert.equal(ble.connected, false);
    assert.match(states.at(-1)[1], /Probando el enlace/);
    finish();
    await connection;
    assert.equal(ble.connected, true);
    assert.deepEqual(states.at(-1), ['connected', 'Prueba correcta: ESP32 confirmó la escritura de STOP.']);
});

test('si falla el STOP inicial se muestra el error y se permite reintentar', async () => {
    const { ble, states, device, setWrite } = fixture();
    setWrite(() => Promise.reject(new Error('Escritura rechazada')));
    await ble.connect();
    assert.equal(ble.connected, false);
    assert.equal(device.gatt.connected, false);
    assert.deepEqual(states.at(-1), ['error', 'No se pudo verificar el envío de STOP. Escritura rechazada']);
    setWrite(() => Promise.resolve());
    await ble.connect();
    assert.equal(ble.connected, true);
});

test('cerrar el selector sin elegir dispositivo muestra un error recuperable', async () => {
    const states = [];
    const ble = createBle({
        bluetooth: { async requestDevice() { throw new DOMException('Cancelled', 'NotFoundError'); } },
        onStatus: (status, message) => states.push([status, message]),
    });
    await ble.connect();
    assert.equal(ble.connected, false);
    assert.equal(states.at(-1)[0], 'error');
    assert.match(states.at(-1)[1], /Bluetooth activo/);
});

test('web y sketch usan el mismo servicio y característica', () => {
    const sketch = readFileSync(new URL('../firmware/RobotRALabBle/RobotRALabBle.ino', import.meta.url), 'utf8');
    assert.ok(sketch.includes('SERVICE_UUID[] = "' + SERVICE + '"'));
    assert.ok(sketch.includes('COMMAND_UUID[] = "' + COMMAND + '"'));
});
