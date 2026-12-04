import { byId } from './cards.mjs';

export function bindManual(panel, safety) {
    const releases = new Map();
    function release(token) {
        const button = releases.get(token);
        if (!button) return;
        releases.delete(token);
        button.classList.remove('active');
        safety.manualRelease(token);
    }

    for (const button of panel.querySelectorAll('[data-command]')) {
        const { id, kind } = byId.get(button.dataset.command);
        if (kind !== 'movement') {
            button.addEventListener('click', () => safety.manualPress(id));
            continue;
        }
        function press(token, event) {
            event.preventDefault();
            if (releases.has(token)) return;
            if (safety.manualPress(id, token)) {
                releases.set(token, button);
                button.classList.add('active');
            }
        }
        button.addEventListener('pointerdown', event => {
            if (event.button !== 0) return;
            button.setPointerCapture(event.pointerId);
            press(event.pointerId, event);
        });
        for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
            button.addEventListener(name, event => release(event.pointerId));
        }
        button.addEventListener('contextmenu', event => event.preventDefault());
        button.addEventListener('keydown', event => {
            if (!event.repeat && (event.key === ' ' || event.key === 'Enter')) press(event.key, event);
        });
        button.addEventListener('keyup', event => release(event.key));
        button.addEventListener('blur', () => {
            for (const [token, owner] of releases) {
                if (owner === button) release(token);
            }
        });
    }
    return () => {
        for (const token of releases.keys()) release(token);
    };
}
