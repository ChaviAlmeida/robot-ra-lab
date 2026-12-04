import { byId, cards, dictionaryName } from './cards.mjs';

export function renderControls(panel) {
    for (const { id, label } of cards) {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.command = id;
        button.className = id === 'STOP' ? 'btn-manual stop' : 'btn-manual';
        button.textContent = id === 'STOP' ? 'STOP manual' : label;
        panel.append(button);
    }
}

export function renderCards(grid) {
    if (!globalThis.AR?.Dictionary) return false;
    const dictionary = new globalThis.AR.Dictionary(dictionaryName);
    for (const { marker, id, label } of cards) {
        const card = document.createElement('article');
        card.className = 'card-item';
        const image = document.createElement('img');
        image.alt = 'Marcador ArUco ' + marker + ' para ' + id;
        image.src = 'data:image/svg+xml,' + encodeURIComponent(dictionary.generateSVG(marker));
        const code = document.createElement('strong');
        code.textContent = id + ' · ' + marker;
        const action = document.createElement('span');
        action.textContent = label;
        card.append(image, code, action);
        grid.append(card);
    }
    return true;
}

export function showCommand(display, reason, event) {
    display.textContent = byId.get(event.command).state;
    display.dataset.stop = String(event.command === 'STOP');
    reason.textContent = event.reason || 'Entrada por ' + event.source;
}
