// Genera n8n/rt-interpretar-informe.json a partir del código de los nodos en n8n/code/.
// Uso: npm run n8n:build   (luego importe el JSON en n8n: Workflows → Import from File)
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = dirname(fileURLToPath(import.meta.url));
const code = (f) => readFileSync(join(dir, 'code', f), 'utf8');

const workflow = {
  name: 'RT · Interpretar informe de campo (Gemini)',
  nodes: [
    {
      id: '7d1f3c52-1b6e-4f0a-9a43-3d2f5b0f9a01',
      name: 'Webhook',
      type: 'n8n-nodes-base.webhook',
      typeVersion: 2,
      position: [0, 0],
      webhookId: '2b9f6f3e-5d0a-4a7c-8f8e-6c1a3e9d7b10',
      parameters: {
        httpMethod: 'POST',
        path: 'rt-interpretar',
        authentication: 'headerAuth',
        responseMode: 'responseNode',
        // Cambie "*" por el dominio donde publique la app (ej. https://app.rtsoldeing.com)
        options: { allowedOrigins: '*' },
      },
    },
    {
      id: '7d1f3c52-1b6e-4f0a-9a43-3d2f5b0f9a02',
      name: 'Preparar solicitud',
      type: 'n8n-nodes-base.code',
      typeVersion: 2,
      position: [240, 0],
      parameters: { jsCode: code('preparar-solicitud.js') },
    },
    {
      id: '7d1f3c52-1b6e-4f0a-9a43-3d2f5b0f9a03',
      name: 'Gemini',
      type: 'n8n-nodes-base.httpRequest',
      typeVersion: 4.2,
      position: [480, 0],
      parameters: {
        method: 'POST',
        url: '=https://generativelanguage.googleapis.com/v1beta/models/{{ $json.model }}:generateContent',
        authentication: 'genericCredentialType',
        genericAuthType: 'httpHeaderAuth',
        sendBody: true,
        specifyBody: 'json',
        jsonBody: '={{ JSON.stringify($json.geminiBody) }}',
        options: { timeout: 60000 },
      },
    },
    {
      id: '7d1f3c52-1b6e-4f0a-9a43-3d2f5b0f9a04',
      name: 'Leer respuesta',
      type: 'n8n-nodes-base.code',
      typeVersion: 2,
      position: [720, 0],
      parameters: { jsCode: code('leer-respuesta.js') },
    },
    {
      id: '7d1f3c52-1b6e-4f0a-9a43-3d2f5b0f9a05',
      name: 'Responder',
      type: 'n8n-nodes-base.respondToWebhook',
      typeVersion: 1.1,
      position: [960, 0],
      parameters: { respondWith: 'firstIncomingItem', options: {} },
    },
  ],
  connections: {
    Webhook: { main: [[{ node: 'Preparar solicitud', type: 'main', index: 0 }]] },
    'Preparar solicitud': { main: [[{ node: 'Gemini', type: 'main', index: 0 }]] },
    Gemini: { main: [[{ node: 'Leer respuesta', type: 'main', index: 0 }]] },
    'Leer respuesta': { main: [[{ node: 'Responder', type: 'main', index: 0 }]] },
  },
  settings: { executionOrder: 'v1' },
  pinData: {},
};

writeFileSync(join(dir, 'rt-interpretar-informe.json'), JSON.stringify(workflow, null, 2) + '\n');
console.log('n8n/rt-interpretar-informe.json generado');
