export function createEventLog(body) {
    const timeFormat = new Intl.DateTimeFormat('es-EC', { timeStyle: 'medium' });
    return ({ time, detected, command, reason, source }) => {
        const row = body.insertRow(0);
        for (const value of [timeFormat.format(time), detected.join(', ') || '—', command, source, reason || '—']) {
            row.insertCell().textContent = value;
        }
        if (body.rows.length > 100) body.deleteRow(-1);
    };
}
