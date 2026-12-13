import http from 'node:http';
import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import service from './service.cjs';

export const { apiPath } = service;
export const server = http.createServer(service.createHandler(name => fs.readFile(new URL(name, import.meta.url))));
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.BILI_COMMENTS_PORT || 8765);
  server.listen(port, '127.0.0.1', () => console.log(`Bilibili comments: http://127.0.0.1:${port}/?bvid=BV1rpWjevEip`));
}
