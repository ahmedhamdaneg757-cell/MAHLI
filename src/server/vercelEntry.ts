import type { IncomingMessage, ServerResponse } from 'http';
import { createApp } from './createApp';

const app = createApp();

export default function vercelHandler(req: IncomingMessage, res: ServerResponse) {
  try {
    const rawUrl = req.url || '/api';
    const parsed = new URL(rawUrl, 'http://localhost');
    const sahlPath = parsed.searchParams.get('__sahl_path');

    if (sahlPath !== null) {
      parsed.searchParams.delete('__sahl_path');
      const cleanSubpath = sahlPath.replace(/^\/+/, '');
      const qs = parsed.searchParams.toString();
      req.url = `/api${cleanSubpath ? `/${cleanSubpath}` : ''}${qs ? `?${qs}` : ''}`;
    }
  } catch {
    // Keep original req.url if URL parsing fails
  }

  return app(req as Parameters<typeof app>[0], res as Parameters<typeof app>[1]);
}
