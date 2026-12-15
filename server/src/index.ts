import http from 'node:http';
import { loadConfig } from './config';
import {
  handleSupabaseWebhook,
  SupabaseWebhookPayload,
  verifyWebhookSecret,
} from './routes/webhookHandler';
import { createSupabaseAdmin } from './supabaseAdmin';
import { runLockEnforcer } from './workers/lockEnforcer';
import { runProofReaper } from './workers/proofReaper';

const MAX_BODY_BYTES = 256 * 1024;

function readJsonBody(req: http.IncomingMessage): Promise<SupabaseWebhookPayload> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let totalBytes = 0;

    req.on('data', (chunk: Buffer) => {
      totalBytes += chunk.length;
      if (totalBytes > MAX_BODY_BYTES) {
        reject(new Error('Request body too large.'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? (JSON.parse(raw) as SupabaseWebhookPayload) : {});
      } catch {
        reject(new Error('Invalid JSON payload.'));
      }
    });

    req.on('error', reject);
  });
}

function sendJson(
  res: http.ServerResponse,
  statusCode: number,
  body: Record<string, unknown>
): void {
  res.writeHead(statusCode, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
}

async function runSinglePass(): Promise<void> {
  const config = loadConfig();
  const supabase = createSupabaseAdmin(config);
  const [lockResult, reaperResult] = await Promise.all([
    runLockEnforcer(supabase),
    runProofReaper(supabase),
  ]);
  process.stdout.write(
    `${JSON.stringify({ mode: 'once', lockResult, reaperResult })}\n`
  );
}

async function startDaemon(): Promise<void> {
  const config = loadConfig();
  const supabase = createSupabaseAdmin(config);

  let lockRunning = false;
  let reaperRunning = false;

  const tickLockEnforcer = async (): Promise<void> => {
    if (lockRunning) return;
    lockRunning = true;
    try {
      const result = await runLockEnforcer(supabase);
      if (result.devicesLocked > 0 || result.notificationsSent > 0) {
        process.stdout.write(`${JSON.stringify({ worker: 'lockEnforcer', ...result })}\n`);
      }
    } catch (err) {
      process.stderr.write(
        `[lockEnforcer] ${err instanceof Error ? err.message : String(err)}\n`
      );
    } finally {
      lockRunning = false;
    }
  };

  const tickProofReaper = async (): Promise<void> => {
    if (reaperRunning) return;
    reaperRunning = true;
    try {
      const result = await runProofReaper(supabase);
      if (result.expiredFound > 0) {
        process.stdout.write(`${JSON.stringify({ worker: 'proofReaper', ...result })}\n`);
      }
    } catch (err) {
      process.stderr.write(
        `[proofReaper] ${err instanceof Error ? err.message : String(err)}\n`
      );
    } finally {
      reaperRunning = false;
    }
  };

  const server = http.createServer(async (req, res) => {
    const urlPath = (req.url || '').split('?')[0];

    if (req.method === 'GET' && urlPath === '/health') {
      sendJson(res, 200, { ok: true, service: 'chorpy-server-workers' });
      return;
    }

    if (req.method === 'POST' && urlPath === '/webhooks/supabase') {
      const headerSecret = req.headers['x-chorpy-webhook-secret'];
      const receivedSecret = Array.isArray(headerSecret) ? headerSecret[0] : headerSecret;

      if (!verifyWebhookSecret(receivedSecret, config.webhookSecret)) {
        sendJson(res, 401, { error: 'Unauthorized webhook request.' });
        return;
      }

      try {
        const payload = await readJsonBody(req);
        const result = await handleSupabaseWebhook(supabase, payload);
        sendJson(res, 200, { ok: true, ...result });
      } catch (err) {
        sendJson(res, 400, {
          error: err instanceof Error ? err.message : 'Bad webhook request.',
        });
      }
      return;
    }

    sendJson(res, 404, { error: 'Not found.' });
  });

  server.listen(config.port, () => {
    process.stdout.write(`Chorpy worker server listening on port ${config.port}\n`);
  });

  void tickLockEnforcer();
  void tickProofReaper();

  const lockTimer = setInterval(() => void tickLockEnforcer(), config.lockPollIntervalMs);
  const reaperTimer = setInterval(() => void tickProofReaper(), config.reaperIntervalMs);

  const shutdown = (): void => {
    clearInterval(lockTimer);
    clearInterval(reaperTimer);
    server.close(() => process.exit(0));
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

const isOnce = process.argv.includes('--once');

(isOnce ? runSinglePass() : startDaemon()).catch((err) => {
  process.stderr.write(
    `[fatal] ${err instanceof Error ? err.message : String(err)}\n`
  );
  process.exit(1);
});
