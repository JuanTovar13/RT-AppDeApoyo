// Sirve las funciones de /api en local contra los emuladores, sin enviar correos de verdad:
// los imprime en consola. Uso: npm run api:dev  (con `npm run emulators` y `npm run dev:emu` corriendo)
import http from 'node:http';

process.env.FIRESTORE_EMULATOR_HOST ??= '127.0.0.1:8080';
process.env.FIREBASE_PROJECT_ID ??= 'demo-rt-link';
process.env.MAIL_TRANSPORT ??= 'json';

const routes = {
  '/api/notify-ticket': (await import('../api/notify-ticket.js')).default,
  '/api/send-order': (await import('../api/send-order.js')).default,
  '/api/notify-assign': (await import('../api/notify-assign.js')).default,
};

http
  .createServer(async (req, res) => {
    const handler = routes[req.url.split('?')[0]];
    let raw = '';
    for await (const c of req) raw += c;
    try {
      req.body = raw ? JSON.parse(raw) : {};
    } catch {
      req.body = {};
    }
    // mismos ayudantes que da Vercel
    res.status = (c) => ((res.statusCode = c), res);
    res.json = (o) => (res.setHeader('Content-Type', 'application/json'), res.end(JSON.stringify(o)));
    if (!handler) return res.status(404).json({ error: 'No existe' });
    await handler(req, res);
  })
  .listen(3001, () => console.log('API local en http://127.0.0.1:3001 (correos simulados)'));
