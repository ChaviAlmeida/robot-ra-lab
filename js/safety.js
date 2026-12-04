import { byId } from './cards.mjs';
import { createCommands } from './commands.js';

export const LOSS_MS = 200;
export const FRAME_TIMEOUT_MS = 350;
const PULSE_MS = 500;

export function createSafety({ onEvent, now = () => performance.now() }) {
    const commands = createCommands(onEvent);
    const gripSeen = new Map();
    let detected = [];
    let cameraRunning = false;
    let stopped = false;
    let visible = true;
    let lastFrame = -Infinity;
    let lastMovement = -Infinity;
    let lastStopCard = -Infinity;
    let pulseUntil = -Infinity;
    const held = new Map();
    let blockedByCard = false;

    function emit(command, reason, source, force) {
        commands.emit(command, reason, detected, source, force);
    }

    function stop(reason, force) {
        if (force) held.clear();
        lastMovement = -Infinity;
        pulseUntil = -Infinity;
        emit('STOP', reason, 'seguridad', force);
    }

    function reset(reason, running = false) {
        cameraRunning = running;
        lastFrame = now();
        blockedByCard = false;
        lastStopCard = -Infinity;
        detected = [];
        stop(reason, true);
    }

    function tick() {
        const time = now();
        if (cameraRunning && time - lastFrame >= FRAME_TIMEOUT_MS) {
            reset('Sin fotogramas recientes');
            return;
        }
        const { command, source } = commands.state;
        if (source === 'cámara' && byId.get(command).kind === 'movement' &&
            time - lastMovement >= LOSS_MS) stop('Tarjeta de movimiento perdida');
        if (byId.get(command).kind === 'pulse' && time >= pulseUntil) stop('Acción puntual finalizada');
    }

    function frame(ids) {
        if (!cameraRunning || !visible) return;
        const time = now();
        tick();
        if (!cameraRunning) return;
        lastFrame = time;
        detected = [...new Set(ids.filter(id => byId.has(id)))].sort();
        const entering = new Set();
        for (const id of gripSeen.keys()) {
            if (!detected.includes(id) && time - gripSeen.get(id) >= LOSS_MS) gripSeen.delete(id);
        }
        for (const id of detected) {
            if (byId.get(id).kind !== 'pulse') continue;
            if (!gripSeen.has(id)) entering.add(id);
            gripSeen.set(id, time);
        }

        if (detected.includes('STOP')) lastStopCard = time;
        const cameraStop = time - lastStopCard < LOSS_MS;
        blockedByCard = cameraStop || detected.length > 1;
        if (stopped) return;
        if (blockedByCard) {
            stop(cameraStop ? 'Tarjeta STOP' : 'Conflicto entre tarjetas');
            return;
        }
        const id = detected[0];
        if (held.size) {
            if (id && [...held.values()].some(command => command !== id)) stop('Conflicto entre tarjeta y control manual');
            return;
        }
        if (!id) return;
        if (byId.get(id).kind === 'movement') {
            lastMovement = time;
            emit(id, '', 'cámara');
        } else if (entering.has(id)) {
            if (byId.get(commands.state.command).kind === 'movement') stop('Tarjeta de movimiento reemplazada');
            pulseUntil = time + PULSE_MS;
            emit(id, '', 'cámara', true);
        } else if (byId.get(commands.state.command).kind === 'movement') {
            stop('Tarjeta de movimiento reemplazada');
        }
    }

    emit('STOP', 'Estado inicial', 'seguridad');
    return {
        get state() { return commands.state; },
        get detected() { return [...detected]; },
        get cameraRunning() { return cameraRunning; },
        get stopped() { return stopped; },
        frame, tick, reset,
        visibility(isVisible) {
            visible = isVisible;
            if (!visible) reset('Página oculta o cambio de pantalla');
        },
        manualStop() {
            stopped = true;
            stop('STOP manual', true);
        },
        resume() {
            if (!stopped || !visible) return;
            stopped = false;
            stop('Control reanudado', true);
        },
        manualPress(id, token) {
            if (id === 'STOP') return this.manualStop();
            if (!visible || stopped || blockedByCard) return;
            const card = byId.get(id);
            if (!card) return;
            const alreadyHeld = held.size > 0;
            if (card.kind === 'movement') held.set(token, id);
            if (alreadyHeld || detected.some(candidate => candidate !== id) ||
                (commands.state.source === 'cámara' && commands.state.command !== id &&
                commands.state.command !== 'STOP')) {
                stop('Conflicto con el control manual');
                return card.kind === 'movement';
            }
            pulseUntil = now() + PULSE_MS;
            emit(id, '', 'manual', card.kind === 'pulse');
            return card.kind === 'movement';
        },
        manualRelease(token) {
            if (held.delete(token)) stop('Control manual liberado');
        },
    };
}
