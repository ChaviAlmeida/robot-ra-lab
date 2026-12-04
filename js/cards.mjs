export const dictionaryName = 'ARUCO_MIP_36h12';

export const cards = [
    { marker: 0, id: 'FWD', label: 'Avanzar', state: 'AVANZAR', kind: 'movement' },
    { marker: 1, id: 'BACK', label: 'Retroceder', state: 'RETROCEDER', kind: 'movement' },
    { marker: 2, id: 'LEFT', label: 'Girar a la izquierda', state: 'IZQUIERDA', kind: 'movement' },
    { marker: 3, id: 'RIGHT', label: 'Girar a la derecha', state: 'DERECHA', kind: 'movement' },
    { marker: 4, id: 'STOP', label: 'Detener', state: 'STOP', kind: 'stop' },
    { marker: 5, id: 'GRIP_OPEN', label: 'Abrir gripper', state: 'ABRIR GRIPPER', kind: 'pulse' },
    { marker: 6, id: 'GRIP_CLOSE', label: 'Cerrar gripper', state: 'CERRAR GRIPPER', kind: 'pulse' },
];

export const byId = new Map(cards.map(card => [card.id, card]));
export const byMarker = new Map(cards.map(card => [card.marker, card.id]));
