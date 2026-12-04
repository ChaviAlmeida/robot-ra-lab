import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cards } from '../js/cards.mjs';
import { createSafety, FRAME_TIMEOUT_MS, LOSS_MS } from '../js/safety.js';

function fixture() {
    let time = 0;
    const events = [];
    const safety = createSafety({ now: () => time, onEvent: event => events.push(event) });
    return { safety, events, advance: ms => { time += ms; } };
}

test('estado inicial STOP', () => {
    const { safety } = fixture();
    assert.equal(safety.state.command, 'STOP');
    assert.equal(safety.state.reason, 'Estado inicial');
});

for (const { id } of cards) {
    test('genera ' + id + ' por cámara y por control manual independiente', () => {
        const { safety } = fixture();
        safety.reset('Inicio', true);
        safety.frame([id]);
        assert.deepEqual(safety.state.detected, [id]);
        assert.equal(safety.state.command, id);
        assert.equal(safety.state.source, id === 'STOP' ? 'seguridad' : 'cámara');

        const manual = fixture().safety;
        manual.manualPress(id, 0);
        assert.equal(manual.state.command, id);
        assert.equal(manual.state.source, id === 'STOP' ? 'seguridad' : 'manual');
    });
}

test('tolera pérdida breve y pasa a STOP al vencer el plazo', () => {
    const { safety, advance } = fixture();
    safety.reset('Inicio', true);
    safety.frame(['FWD']);
    advance(LOSS_MS - 1);
    safety.frame([]);
    assert.equal(safety.state.command, 'FWD');
    advance(1);
    safety.tick();
    assert.equal(safety.state.command, 'STOP');
    assert.equal(safety.state.reason, 'Tarjeta de movimiento perdida');
});

test('fotogramas recientes mantienen el movimiento; el video congelado termina la sesión', () => {
    const { safety, advance } = fixture();
    safety.reset('Inicio', true);
    safety.frame(['LEFT']);
    for (let i = 0; i < 20; i++) {
        advance(100);
        safety.frame(['LEFT']);
        assert.equal(safety.state.command, 'LEFT');
    }
    advance(FRAME_TIMEOUT_MS);
    safety.tick();
    assert.equal(safety.state.command, 'STOP');
    assert.equal(safety.cameraRunning, false);
});

test('STOP por tarjeta prevalece sobre cámara y manual; STOP manual queda enclavado', () => {
    const { safety } = fixture();
    safety.reset('Inicio', true);
    safety.manualPress('FWD', 1);
    safety.frame(['RIGHT', 'GRIP_OPEN', 'STOP']);
    assert.equal(safety.state.reason, 'Tarjeta STOP');
    safety.manualPress('LEFT', 2);
    assert.equal(safety.state.command, 'STOP');
    safety.manualStop();
    safety.frame(['RIGHT']);
    safety.manualPress('GRIP_CLOSE');
    assert.equal(safety.state.reason, 'STOP manual');
    safety.reset('Reinicio', true);
    safety.frame(['RIGHT']);
    assert.equal(safety.state.command, 'STOP');
    safety.resume();
    safety.frame(['RIGHT']);
    assert.equal(safety.state.command, 'RIGHT');
});

test('conflictos entre tarjetas no emiten movimiento ni gripper', () => {
    const { safety, events } = fixture();
    safety.reset('Inicio', true);
    safety.frame(['FWD', 'FWD']);
    assert.equal(safety.state.command, 'FWD');
    safety.frame(['FWD', 'BACK']);
    assert.equal(safety.state.reason, 'Conflicto entre tarjetas');
    safety.frame(['FWD', 'GRIP_OPEN']);
    safety.frame(['GRIP_OPEN', 'GRIP_CLOSE']);
    safety.frame(['GRIP_OPEN']);
    assert.equal(safety.state.command, 'STOP');
    assert.ok(!events.some(event => event.command.startsWith('GRIP')));
});

for (const id of ['GRIP_OPEN', 'GRIP_CLOSE']) {
    test(id + ' emite una vez y se rearma tras desaparecer', () => {
        const { safety, events, advance } = fixture();
        safety.reset('Inicio', true);
        safety.frame([id]);
        for (let i = 0; i < 8; i++) {
            advance(100);
            safety.frame([id]);
        }
        assert.equal(safety.state.command, 'STOP');
        advance(100);
        safety.frame([]);
        safety.frame([id]);
        assert.equal(events.filter(event => event.command === id).length, 1);
        advance(LOSS_MS);
        safety.frame([]);
        safety.frame([id]);
        assert.equal(events.filter(event => event.command === id).length, 2);
    });
}

test('al reemplazar una tarjeta de movimiento por un gripper se emite STOP antes del pulso', () => {
    const { safety, events } = fixture();
    safety.reset('Inicio', true);
    safety.frame(['FWD']);
    safety.frame(['GRIP_CLOSE']);
    assert.deepEqual(events.slice(-2).map(event => event.command), ['STOP', 'GRIP_CLOSE']);
});

test('soltar el botón manual genera STOP y se rechazan órdenes manuales contradictorias', () => {
    const { safety } = fixture();
    safety.manualPress('BACK', 1);
    safety.manualRelease(1);
    assert.equal(safety.state.reason, 'Control manual liberado');
    safety.manualPress('LEFT', 1);
    safety.manualPress('RIGHT', 2);
    assert.equal(safety.state.reason, 'Conflicto con el control manual');
    safety.manualRelease(2);
    assert.equal(safety.state.command, 'STOP');
    safety.manualRelease(1);
    assert.equal(safety.state.command, 'STOP');
});

test('una tarjeta contradictoria mantiene STOP mientras se sostiene el botón manual', () => {
    const { safety } = fixture();
    safety.reset('Inicio', true);
    safety.manualPress('LEFT', 1);
    safety.frame(['RIGHT']);
    safety.frame(['RIGHT']);
    safety.frame(['LEFT']);
    assert.equal(safety.state.command, 'STOP');
    safety.manualRelease(1);
    assert.equal(safety.state.command, 'STOP');
    safety.frame(['RIGHT']);
    assert.equal(safety.state.command, 'RIGHT');
});

test('ocultar la página detiene movimiento y bloquea entradas hasta volver', () => {
    const { safety } = fixture();
    safety.reset('Inicio', true);
    safety.frame(['BACK']);
    safety.visibility(false);
    safety.frame(['BACK']);
    safety.manualPress('RIGHT', 1);
    assert.equal(safety.state.reason, 'Página oculta o cambio de pantalla');
    assert.equal(safety.state.command, 'STOP');
    safety.visibility(true);
    safety.manualPress('RIGHT', 1);
    assert.equal(safety.state.command, 'RIGHT');
});

for (const reason of ['Error de cámara', 'Error de reconocimiento', 'Reinicio del reconocimiento']) {
    test(reason + ' produce STOP y descarta fotogramas de la sesión anterior', () => {
        const { safety } = fixture();
        safety.reset('Inicio', true);
        safety.frame(['FWD']);
        safety.reset(reason);
        safety.frame(['FWD']);
        assert.equal(safety.state.command, 'STOP');
        assert.equal(safety.state.reason, reason);
        safety.manualPress('BACK', 1);
        assert.equal(safety.state.command, 'BACK');
    });
}

test('una pérdida breve de la tarjeta STOP no habilita otros movimientos', () => {
    const { safety, advance } = fixture();
    safety.reset('Inicio', true);
    safety.frame(['STOP']);
    advance(LOSS_MS - 1);
    safety.frame(['FWD']);
    safety.manualPress('FWD', 1);
    assert.equal(safety.state.reason, 'Tarjeta STOP');
    advance(1);
    safety.frame(['FWD']);
    assert.equal(safety.state.command, 'FWD');
});
