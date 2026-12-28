import express from 'express';
import { createServer as createHttpServer } from 'http';
import path from 'path';
import dotenv from 'dotenv';
import {
  securityHeaders,
  requireSameOrigin,
  apiRateLimiter,
  inlineMediaJsonParser,
  textCommandJsonParser,
  enforceInlineMediaOrTextPayloadLimit,
  validateAgentCommandRequest,
  sanitizeAgentCommandPayload,
  validateGroundingDatesRequest,
  sanitizeGroundingDatesPayload,
  validateResolveLocationRequest,
  sanitizeResolveLocationPayload,
  validateEnrichLocationsRequest,
  sanitizeEnrichLocationsPayload,
  validateTtsRequest,
  validateAndSanitizeOllamaProxyRequest,
  sanitizeClientGeminiApiKey,
  validateVerifyCloudKeyRequest,
  getHostHardwareMetrics,
  toSafeErrorResponse,
  logSafeServerError,
  apiErrorHandler,
} from './src/server/security';
import {
  executeGeminiAgentCommand,
  executeGeminiAgentCommandStream,
  executeGroundedDateDiscoveryCommand,
  executeResolveLocationCommand,
  executeBatchEnrichLocationsCommand,
  verifyAndListCloudModels,
  isGeminiConfigured,
} from './src/server/geminiAgent';
import { executeGeminiTtsCommand } from './src/server/ttsService';
import { registerExternalSyncRoutes } from './src/server/externalSyncRoutes';
import { registerPushRoutes } from './src/server/pushRoutes';
import { registerHolidayRoutes } from './src/server/holidayService';
import {
  attachCollabWebSocketServer,
  registerCollabRoutes,
} from './src/server/collabWsServer';
import {
  attachYjsSharePassWebSocketServer,
  registerYjsSharePassRoutes,
} from './src/server/yjsE2eeWorkspaceServer';

dotenv.config();

const app = express();
const PORT = 3000;

app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(securityHeaders);
app.use('/api', requireSameOrigin);
app.options('/api/*', (_req, res) => {
  res.setHeader('Allow', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.sendStatus(204);
});

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    geminiEnabled: isGeminiConfigured(),
  });
});

// Cloud Gemini API Key 연결 검증 및 사용 가능 모델 목록 조회 엔드포인트
app.post(
  '/api/agent/cloud-models',
  apiRateLimiter,
  textCommandJsonParser,
  async (req, res) => {
    const validation = validateVerifyCloudKeyRequest(
      req.body,
      req.headers['x-gemini-api-key']
    );
    if (!validation.ok) {
      res.status(200).json({
        ok: false,
        models: [],
        error: validation.error,
      });
      return;
    }

    const result = await verifyAndListCloudModels(validation.value.apiKey);
    res.status(200).json(result);
  }
);

// 인라인 미디어/첨부 파일을 처리하는 엔드포인트: 인라인 첨부 포함 시에만 18MB 허용, 일반 텍스트 명령은 512KB 강제
app.post(
  '/api/agent/command',
  apiRateLimiter,
  inlineMediaJsonParser,
  enforceInlineMediaOrTextPayloadLimit,
  async (req, res) => {
    try {
      const validation = validateAgentCommandRequest(req.body);
      if (!validation.ok) {
        res.status(validation.status).json({ error: validation.error });
        return;
      }

      const sanitizedPayload = sanitizeAgentCommandPayload(validation.value);
      if (
        !sanitizedPayload.prompt &&
        !sanitizedPayload.image &&
        sanitizedPayload.attachments.length === 0
      ) {
        res.status(400).json({ error: '자연어 지시나 분석할 파일을 전달해 주세요.' });
        return;
      }

      const customApiKey = sanitizeClientGeminiApiKey(req.headers['x-gemini-api-key']);
      const result = await executeGeminiAgentCommand(sanitizedPayload, customApiKey);
      res.json(result);
    } catch (err: unknown) {
      logSafeServerError('Agent Command API', err);
      const safe = toSafeErrorResponse(err, 'command', true);
      res
        .status(safe.status)
        .json({ error: safe.error, ...(safe.code ? { code: safe.code } : {}) });
    }
  }
);

// 실시간 SSE 스트리밍 일정 에이전트 엔드포인트
app.post(
  '/api/agent/command-stream',
  apiRateLimiter,
  inlineMediaJsonParser,
  enforceInlineMediaOrTextPayloadLimit,
  async (req, res) => {
    const validation = validateAgentCommandRequest(req.body);
    if (!validation.ok) {
      res.status(validation.status).json({ error: validation.error });
      return;
    }

    const sanitizedPayload = sanitizeAgentCommandPayload(validation.value);
    if (
      !sanitizedPayload.prompt &&
      !sanitizedPayload.image &&
      sanitizedPayload.attachments.length === 0
    ) {
      res.status(400).json({ error: '자연어 지시나 분석할 파일을 전달해 주세요.' });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    let clientClosed = false;
    req.on('close', () => {
      clientClosed = true;
    });

    const writeSse = (event: string, data: unknown) => {
      if (clientClosed || res.writableEnded) return;
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    try {
      const customApiKey = sanitizeClientGeminiApiKey(req.headers['x-gemini-api-key']);
      const result = await executeGeminiAgentCommandStream(
        sanitizedPayload,
        (upd) => {
          writeSse(upd.type, upd);
        },
        customApiKey
      );
      writeSse('done', result);
      if (!res.writableEnded) {
        res.end();
      }
    } catch (err: unknown) {
      logSafeServerError('Agent Stream API', err);
      const safe = toSafeErrorResponse(err, 'command', true);
      writeSse('error', {
        error: safe.error,
        status: safe.status,
        ...(safe.code ? { code: safe.code } : {}),
      });
      if (!res.writableEnded) {
        res.end();
      }
    }
  }
);

// 일반 텍스트 명령 엔드포인트: 엄격한 512KB 페이로드 상한 적용
app.post(
  '/api/agent/grounding-dates',
  apiRateLimiter,
  textCommandJsonParser,
  async (req, res) => {
    try {
      const validation = validateGroundingDatesRequest(req.body);
      if (!validation.ok) {
        res.status(validation.status).json({ error: validation.error });
        return;
      }

      const sanitizedPayload = sanitizeGroundingDatesPayload(validation.value);
      const customApiKey = sanitizeClientGeminiApiKey(req.headers['x-gemini-api-key']);
      const result = await executeGroundedDateDiscoveryCommand(sanitizedPayload, customApiKey);
      res.json(result);
    } catch (err: unknown) {
      logSafeServerError('Grounding Dates API', err);
      const safe = toSafeErrorResponse(err, 'grounding', false);
      res
        .status(safe.status)
        .json({ error: safe.error, ...(safe.code ? { code: safe.code } : {}) });
    }
  }
);

// 일반 텍스트 명령 엔드포인트: 엄격한 512KB 페이로드 상한 적용
app.post(
  '/api/agent/resolve-location',
  apiRateLimiter,
  textCommandJsonParser,
  async (req, res) => {
    try {
      const validation = validateResolveLocationRequest(req.body);
      if (!validation.ok) {
        res.status(validation.status).json({ error: validation.error });
        return;
      }

      const sanitizedPayload = sanitizeResolveLocationPayload(validation.value);
      if (!sanitizedPayload.location && !sanitizedPayload.locationAddress) {
        res.status(400).json({ error: '탐색할 장소명 또는 주소를 입력해 주세요.' });
        return;
      }

      const customApiKey = sanitizeClientGeminiApiKey(req.headers['x-gemini-api-key']);
      const result = await executeResolveLocationCommand(sanitizedPayload, customApiKey);
      res.json(result);
    } catch (err: unknown) {
      logSafeServerError('Resolve Location API', err);
      const safe = toSafeErrorResponse(err, 'location', false);
      res
        .status(safe.status)
        .json({ error: safe.error, ...(safe.code ? { code: safe.code } : {}) });
    }
  }
);

// 백그라운드 비동기 일괄 장소 주소·좌표 보강 엔드포인트
app.post(
  '/api/agent/enrich-locations',
  apiRateLimiter,
  textCommandJsonParser,
  async (req, res) => {
    try {
      const validation = validateEnrichLocationsRequest(req.body);
      if (!validation.ok) {
        res.status(validation.status).json({ error: validation.error });
        return;
      }

      const sanitizedPayload = sanitizeEnrichLocationsPayload(validation.value);
      if (sanitizedPayload.items.length === 0) {
        res.json({ items: [], groundingSources: [], searchQueries: [] });
        return;
      }

      const customApiKey = sanitizeClientGeminiApiKey(req.headers['x-gemini-api-key']);
      const result = await executeBatchEnrichLocationsCommand(sanitizedPayload, customApiKey);
      res.json(result);
    } catch (err: unknown) {
      logSafeServerError('Enrich Locations API', err);
      const safe = toSafeErrorResponse(err, 'location', false);
      res
        .status(safe.status)
        .json({ error: safe.error, ...(safe.code ? { code: safe.code } : {}) });
    }
  }
);

// 자연스러운 신경망 TTS 음성 합성 엔드포인트 (gemini-3.8-flash-lite-tts)
app.post(
  '/api/agent/tts',
  apiRateLimiter,
  textCommandJsonParser,
  async (req, res) => {
    try {
      const validation = validateTtsRequest(req.body);
      if (!validation.ok) {
        res.status(validation.status).json({ error: validation.error });
        return;
      }

      const customApiKey = sanitizeClientGeminiApiKey(req.headers['x-gemini-api-key']);
      const result = await executeGeminiTtsCommand(validation.value, customApiKey);
      res.json(result);
    } catch (err: unknown) {
      logSafeServerError('Agent TTS API', err);
      const safe = toSafeErrorResponse(err, 'command', false);
      res
        .status(safe.status)
        .json({ error: safe.error, ...(safe.code ? { code: safe.code } : {}) });
    }
  }
);

// 로컬 실행 환경 호스트 CPU/메모리 텔레메트리 스냅샷 조회
app.get('/api/agent/system-metrics', apiRateLimiter, (_req, res) => {
  res.json(getHostHardwareMetrics());
});

// 브라우저 CORS 정책으로 로컬 Ollama 직접 호출이 차단될 때 안전하게 중계하는 루프백 전용 프록시
app.post(
  '/api/agent/ollama-proxy',
  apiRateLimiter,
  inlineMediaJsonParser,
  async (req, res) => {
    const validation = validateAndSanitizeOllamaProxyRequest(req.body);
    if (!validation.ok) {
      res.status(validation.status).json({
        ok: false,
        reachable: false,
        error: validation.error,
      });
      return;
    }

    const { targetUrl, endpoint, method, payload } = validation.value;
    const timeoutMs = endpoint === '/api/chat' ? 90_000 : 5_000;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const upstreamRes = await fetch(targetUrl, {
        method,
        headers: method === 'POST' ? { 'Content-Type': 'application/json' } : undefined,
        body: method === 'POST' && payload ? JSON.stringify(payload) : undefined,
        signal: controller.signal,
      });

      const contentType = upstreamRes.headers.get('content-type') || '';
      const rawBody = contentType.includes('application/json')
        ? await upstreamRes.json().catch(() => null)
        : await upstreamRes.text().catch(() => '');

      if (!upstreamRes.ok) {
        res.status(upstreamRes.status).json({
          ok: false,
          reachable: true,
          status: upstreamRes.status,
          error:
            typeof rawBody === 'string' && rawBody.trim()
              ? rawBody.slice(0, 200)
              : `Ollama 응답 오류 (${upstreamRes.status})`,
          hostMetrics: getHostHardwareMetrics(),
        });
        return;
      }

      res.json({
        ok: true,
        reachable: true,
        data: rawBody,
        hostMetrics: getHostHardwareMetrics(),
      });
    } catch (err: unknown) {
      const isTimeout = err instanceof Error && err.name === 'AbortError';
      res.status(200).json({
        ok: false,
        reachable: false,
        timedOut: isTimeout,
        error: isTimeout
          ? '로컬 Ollama 응답 시간이 초과되었습니다 (5초).'
          : '서버 프록시 경로에서도 로컬 Ollama 인스턴스를 찾을 수 없습니다.',
        hostMetrics: getHostHardwareMetrics(),
      });
    } finally {
      clearTimeout(timer);
    }
  }
);

// 외부 캘린더(Microsoft Graph OAuth2 + PKCE 및 RFC 4791 CalDAV) 동기화 라우트 등록
registerExternalSyncRoutes(app);

// 제로 지식(Zero-Knowledge) Web Push VAPID 백그라운드 알림 깨우기 라우트 등록
registerPushRoutes(app);

// 실시간 멀티유저 협업 룸 · 시간대 투표(Proposals) · 공동 런시트 REST 라우트 등록
registerCollabRoutes(app);

// Phase 4: Zero-Knowledge E2EE Yjs CRDT 공동편집 SharePass 워크스페이스 라우트 등록
registerYjsSharePassRoutes(app);

// 국가별 Google 공개 공휴일(.ics) 캐싱 프록시 라우트 등록
registerHolidayRoutes(app);

// 정의되지 않은 /api 경로 요청 시 내부 스택 노출 없이 정갈한 JSON 404 반환
app.use('/api', (_req, res) => {
  res.status(404).json({ error: '요청한 API 경로를 찾을 수 없습니다.' });
});

// JSON 파서 오류(400/413/415) 및 예기치 않은 미들웨어 오류 안전 처리
app.use(apiErrorHandler);

async function startServer() {
  const httpServer = createHttpServer(app);
  attachCollabWebSocketServer(httpServer);
  attachYjsSharePassWebSocketServer(httpServer);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ...(hmrDisabled
          ? { ws: false as const, hmr: false, watch: null }
          : { hmr: { server: httpServer }, watch: {} }),
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static('dist'));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve('dist', 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
