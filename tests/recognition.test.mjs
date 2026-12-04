import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { cards, dictionaryName } from '../js/cards.mjs';
import { readMarkers } from '../js/recognition.js';

const context = {};
for (const file of ['cv.js', 'aruco.js']) {
    runInNewContext(readFileSync(new URL('../vendor/' + file, import.meta.url), 'utf8'), context);
}
const dictionary = new context.AR.Dictionary(dictionaryName);
const detector = new context.AR.Detector({ dictionaryName, maxHammingDistance: 2 });

function renderMarkers(ids) {
    const width = 50 + ids.length * 180;
    const height = 230;
    const data = new Uint8ClampedArray(width * height * 4).fill(255);
    ids.forEach((id, index) => {
        const svg = dictionary.generateSVG(id);
        for (const rect of svg.matchAll(/x="(\d+)" y="(\d+)" width="(\d+)" height="(\d+)" fill="(black|white)"/g)) {
            const [, x, y, w, h, color] = rect;
            for (let row = 0; row < Number(h) * 14; row++) {
                for (let col = 0; col < Number(w) * 14; col++) {
                    const offset = 4 * ((45 + Number(y) * 14 + row) * width + 45 + index * 180 + Number(x) * 14 + col);
                    data.fill(color === 'black' ? 0 : 255, offset, offset + 3);
                }
            }
        }
    });
    return { width, height, data };
}

for (const { marker, id } of cards) {
    test('el detector lee el arte imprimible de ' + id, () => {
        assert.deepEqual(Array.from(readMarkers(detector, renderMarkers([marker]))), [id]);
    });
}

test('distingue varios marcadores y descarta IDs fuera del catálogo', () => {
    assert.deepEqual(Array.from(readMarkers(detector, renderMarkers([0, 4, 7]))).sort(), ['FWD', 'STOP']);
    assert.equal(readMarkers(detector, renderMarkers([])).length, 0);
});
