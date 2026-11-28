import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

interface CachedScoutEntry {
  answer: string;
  sources: Array<{ title: string; uri: string }>;
  expiresAt: number;
}

const scoutCache = new Map<string, CachedScoutEntry>();
const CACHE_TTL_MS = 5 * 60 * 1000;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function classifyGeminiError(error: unknown): { status: number; message: string } {
  const raw = error instanceof Error ? error.message : String(error ?? '');
  const upper = raw.toUpperCase();

  if (upper.includes('429') || upper.includes('RESOURCE_EXHAUSTED') || upper.includes('QUOTA')) {
    return {
      status: 429,
      message:
        'Kuota Gemini API sementara habis atau melewati batas permintaan (429 RESOURCE_EXHAUSTED). Silakan coba lagi beberapa saat, atau pilih API key dengan paket berbayar di panel Settings > Secrets.',
    };
  }
  if (upper.includes('403') || upper.includes('PERMISSION_DENIED') || upper.includes('API_KEY_INVALID')) {
    return {
      status: 403,
      message:
        'API key Gemini tidak valid atau tidak memiliki izin akses (403). Periksa pengaturan kunci di panel Settings > Secrets.',
    };
  }
  if (upper.includes('404') || upper.includes('NOT_FOUND')) {
    return {
      status: 404,
      message: 'Model pencarian Gemini tidak ditemukan atau belum tersedia (404).',
    };
  }

  return {
    status: 500,
    message: 'Layanan pencarian sedang mengalami gangguan sementara. Silakan coba lagi.',
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.post('/api/scout-search', async (req, res) => {
    const rawQuery = typeof req.body?.query === 'string' ? req.body.query.trim() : '';
    const mode = req.body?.mode === 'news' ? 'news' : 'scout';

    if (!rawQuery || rawQuery.length > 240) {
      res.status(400).json({
        error: 'Masukkan kata kunci pencarian sepak bola yang valid (1–240 karakter).',
      });
      return;
    }

    const cacheKey = `${mode}:${rawQuery.toLowerCase()}`;
    const cached = scoutCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      res.json({
        answer: cached.answer,
        sources: cached.sources,
      });
      return;
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      res.status(503).json({
        error: 'Layanan pencarian belum dikonfigurasi (GEMINI_API_KEY tidak tersedia di Settings > Secrets).',
      });
      return;
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const systemInstruction =
      mode === 'news'
        ? 'Kamu adalah analis berita sepak bola untuk manajer klub. Jawab singkat, faktual, dan berbahasa Indonesia dalam 3 poin ringkas berdasarkan hasil pencarian Google terbaru.'
        : 'Kamu adalah kepala pemandu bakat (Chief Scout) sepak bola. Berikan laporan singkat berbahasa Indonesia (maksimal 120 kata) mengenai profil pemain, tren taktik, atau klub yang ditanyakan berdasarkan data pencarian Google terbaru. Sertakan posisi bermain, gaya main, dan kekuatan utama.';

    let lastError: unknown = null;

    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: rawQuery,
          config: {
            systemInstruction,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            tools: [{ googleSearch: {} }],
          },
        });

        const answer = (response.text ?? '').trim();
        const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
        const sources: Array<{ title: string; uri: string }> = [];
        const seen = new Set<string>();

        for (const chunk of chunks) {
          const web = chunk?.web;
          if (web?.uri && !seen.has(web.uri)) {
            seen.add(web.uri);
            sources.push({
              title: web.title || web.uri,
              uri: web.uri,
            });
          }
        }

        if (!answer) {
          res.status(502).json({
            error: 'Tidak ada ringkasan yang dapat diambil dari hasil pencarian saat ini.',
          });
          return;
        }

        const trimmedSources = sources.slice(0, 5);
        scoutCache.set(cacheKey, {
          answer,
          sources: trimmedSources,
          expiresAt: Date.now() + CACHE_TTL_MS,
        });

        res.json({
          answer,
          sources: trimmedSources,
        });
        return;
      } catch (error) {
        lastError = error;
        const rawMsg = error instanceof Error ? error.message.toUpperCase() : '';
        const isTransient = rawMsg.includes('503') || rawMsg.includes('UNAVAILABLE');
        if (isTransient && attempt === 0) {
          await sleep(600);
          continue;
        }
        break;
      }
    }

    const classified = classifyGeminiError(lastError);
    res.status(classified.status).json({
      error: classified.message,
    });
  });

  if (isProduction) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Touchline XI server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
