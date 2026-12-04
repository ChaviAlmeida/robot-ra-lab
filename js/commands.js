export function createCommands(onEvent) {
    let state;
    return {
        get state() { return state; },
        emit(command, reason, detected, source, force = false) {
            if (!force && state?.command === command && state?.reason === reason &&
                state?.source === source && state?.detected.join() === detected.join()) return;
            state = { time: new Date(), command, reason, detected, source };
            onEvent(state);
        },
    };
}
