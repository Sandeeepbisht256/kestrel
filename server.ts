import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import {
  chatWithKestrel,
  diagnoseCameraFrame,
  generateCodeWithKestrel,
  generateDailyBriefing,
} from './server/gemini.ts';
import {
  addEvent,
  addTask,
  deleteDiagnostic,
  deleteEvent,
  deleteSnippet,
  deleteTask,
  getWorkspace,
  saveSnippet,
  toggleDiagnosticStep,
  updateEvent,
  updateTask,
} from './server/store.ts';
import type { CodeLanguage } from './src/types/kestrel.ts';

const app = express();
const PORT = Number(process.env.PORT || 3000);

app.use(express.json({ limit: '20mb' }));

function formatApiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : 'Unexpected server error';
  if (raw.includes('GEMINI_API_KEY')) {
    return { status: 400, message: raw };
  }
  if (raw.includes('API_KEY_INVALID') || raw.includes('400')) {
    return {
      status: 400,
      message: 'Gemini API key appears invalid. Please verify it in Settings > Secrets.',
    };
  }
  if (raw.includes('PERMISSION_DENIED') || raw.includes('403')) {
    return {
      status: 403,
      message: 'Permission denied by Gemini API. Please check your API key in Settings > Secrets.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message: 'Gemini API rate limit reached. Please retry shortly or check quota.',
    };
  }
  return { status: 500, message: raw };
}

// Workspace state
app.get('/api/workspace', (_req, res) => {
  res.json(getWorkspace());
});

// Tasks CRUD
app.post('/api/tasks', (req, res) => {
  const { title, notes, priority, category, dueDate, dueTime } = req.body ?? {};
  if (!title || typeof title !== 'string' || !title.trim()) {
    res.status(400).json({ error: 'Task title is required.' });
    return;
  }
  const task = addTask({ title, notes, priority, category, dueDate, dueTime });
  res.status(201).json({ task, workspace: getWorkspace() });
});

app.patch('/api/tasks/:id', (req, res) => {
  const updated = updateTask(req.params.id, req.body ?? {});
  if (!updated) {
    res.status(404).json({ error: 'Task not found.' });
    return;
  }
  res.json({ task: updated, workspace: getWorkspace() });
});

app.delete('/api/tasks/:id', (req, res) => {
  const ok = deleteTask(req.params.id);
  if (!ok) {
    res.status(404).json({ error: 'Task not found.' });
    return;
  }
  res.json({ ok: true, workspace: getWorkspace() });
});

// Schedule Events CRUD
app.post('/api/events', (req, res) => {
  const { title, date, startTime, endTime, category, location, notes } = req.body ?? {};
  if (!title || !startTime || !endTime) {
    res.status(400).json({ error: 'Event title, startTime, and endTime are required.' });
    return;
  }
  const event = addEvent({ title, date, startTime, endTime, category, location, notes });
  res.status(201).json({ event, workspace: getWorkspace() });
});

app.patch('/api/events/:id', (req, res) => {
  const updated = updateEvent(req.params.id, req.body ?? {});
  if (!updated) {
    res.status(404).json({ error: 'Event not found.' });
    return;
  }
  res.json({ event: updated, workspace: getWorkspace() });
});

app.delete('/api/events/:id', (req, res) => {
  const ok = deleteEvent(req.params.id);
  if (!ok) {
    res.status(404).json({ error: 'Event not found.' });
    return;
  }
  res.json({ ok: true, workspace: getWorkspace() });
});

// Code Snippets CRUD
app.post('/api/snippets', (req, res) => {
  const { id, title, language, code, explanation } = req.body ?? {};
  if (!title || !language || typeof code !== 'string') {
    res.status(400).json({ error: 'Snippet title, language, and code are required.' });
    return;
  }
  const snippet = saveSnippet({ id, title, language, code, explanation });
  res.status(201).json({ snippet, workspace: getWorkspace() });
});

app.delete('/api/snippets/:id', (req, res) => {
  const ok = deleteSnippet(req.params.id);
  if (!ok) {
    res.status(404).json({ error: 'Snippet not found.' });
    return;
  }
  res.json({ ok: true, workspace: getWorkspace() });
});

// Diagnostics management
app.patch('/api/diagnostics/:id/steps/:stepNumber', (req, res) => {
  const report = toggleDiagnosticStep(req.params.id, Number(req.params.stepNumber));
  if (!report) {
    res.status(404).json({ error: 'Diagnostic report not found.' });
    return;
  }
  res.json({ report, workspace: getWorkspace() });
});

app.delete('/api/diagnostics/:id', (req, res) => {
  const ok = deleteDiagnostic(req.params.id);
  if (!ok) {
    res.status(404).json({ error: 'Diagnostic report not found.' });
    return;
  }
  res.json({ ok: true, workspace: getWorkspace() });
});

// Assistant AI Routes
app.post('/api/assistant/chat', async (req, res) => {
  try {
    const { message, history } = req.body ?? {};
    if (!message || typeof message !== 'string') {
      res.status(400).json({ error: 'Message is required.' });
      return;
    }
    const result = await chatWithKestrel({
      message,
      history: Array.isArray(history) ? history : [],
    });
    res.json({ ...result, workspace: getWorkspace() });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post('/api/assistant/briefing', async (_req, res) => {
  try {
    const briefing = await generateDailyBriefing();
    res.json({ briefing });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post('/api/assistant/code', async (req, res) => {
  try {
    const { prompt, language, existingCode } = req.body ?? {};
    if (!prompt || typeof prompt !== 'string') {
      res.status(400).json({ error: 'Code prompt is required.' });
      return;
    }
    const result = await generateCodeWithKestrel({
      prompt,
      language: (language || 'typescript') as CodeLanguage,
      existingCode: typeof existingCode === 'string' ? existingCode : undefined,
    });
    res.json(result);
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post('/api/assistant/diagnose', async (req, res) => {
  try {
    const { imageDataUrl, prompt } = req.body ?? {};
    if (!imageDataUrl || typeof imageDataUrl !== 'string' || !imageDataUrl.startsWith('data:image/')) {
      res.status(400).json({ error: 'Valid base64 imageDataUrl is required.' });
      return;
    }
    const match = imageDataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
    if (!match) {
      res.status(400).json({ error: 'Malformed image data URL.' });
      return;
    }
    const mimeType = match[1];
    const imageBase64 = match[2];

    const report = await diagnoseCameraFrame({
      imageBase64,
      mimeType,
      imageDataUrl,
      userPrompt: typeof prompt === 'string' ? prompt : undefined,
    });
    res.json({ report, workspace: getWorkspace() });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build output not found. Run npm run build.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Kestrel server listening on http://localhost:${PORT}`);
  });
}

startServer();
