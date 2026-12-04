import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const types = {
    html: 'text/html; charset=utf-8',
    css: 'text/css; charset=utf-8',
    js: 'text/javascript; charset=utf-8',
    mjs: 'text/javascript; charset=utf-8',
};

const server = createServer(async (request, response) => {
    try {
        const path = new URL(request.url, 'http://localhost').pathname;
        const file = path === '/' ? '/index.html' : path;
        const type = types[file.split('.').at(-1)];
        if (!type || !/^\/(?:[\w-]+\/)*[\w.-]+$/.test(file)) throw new Error('Ruta no disponible');
        const content = await readFile(new URL('..' + file, import.meta.url));
        response.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' });
        response.end(content);
    } catch {
        response.writeHead(404);
        response.end('Recurso no encontrado');
    }
});

const port = Number(process.env.PORT || 8000);
server.listen(port, '127.0.0.1', () => console.log('Robot RA Lab en http://127.0.0.1:' + port));
