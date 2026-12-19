import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import { createClient } from 'redis';
import { GoogleGenAI, Type } from '@google/genai';

dotenv.config({ path: path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../.env') });

const app = express();
const port = Number(process.env.PORT) || 3001;
const redis = createClient({ url: process.env.REDIS_URL || 'redis://localhost:6379' });
const gemini = process.env.GEMINI_API_KEY ? new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY }) : null;
const model = process.env.GEMINI_MODEL || 'gemini-3.8-flash';
const validStatuses = new Set(['todo', 'in_progress', 'completed']);
const allowedOrigins = new Set([
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  ...(process.env.FRONTEND_ORIGINS || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
]);

redis.on('error', (error) => console.error('Redis connection error:', error.message));
app.use((req, res, next) => {
  const origin = req.get('origin');
  if (origin && !allowedOrigins.has(origin)) {
    return res.status(403).json({ error: 'This website is not allowed to access the API.' });
  }
  if (origin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  }
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});
app.use(express.json({ limit: '128kb' }));

function userFrom(value) {
  if (typeof value !== 'string' || value.trim().length < 1 || value.trim().length > 80) {
    return null;
  }
  return value.trim();
}

function tasksKey(user) {
  const normalized = user.normalize('NFKC').toLowerCase();
  const digest = crypto.createHash('sha256').update(normalized).digest('hex');
  return `followthrough:user:${digest}:tasks`;
}

function isValidDate(value) {
  if (value === '') return true;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function normalizeTask(task) {
  if (!task || typeof task !== 'object') return null;
  const title = typeof task.title === 'string' ? task.title.trim().slice(0, 240) : '';
  const description = typeof task.description === 'string' ? task.description.trim().slice(0, 1000) : '';
  const owner = typeof task.owner === 'string' ? task.owner.trim().slice(0, 100) : '';
  const deadline = typeof task.deadline === 'string' ? task.deadline.trim() : '';
  const status = validStatuses.has(task.status) ? task.status : 'todo';
  if (!title || !isValidDate(deadline)) return null;
  return { title, description, owner, deadline, status };
}

async function listTasks(user) {
  const entries = await redis.hGetAll(tasksKey(user));
  return Object.values(entries).map((value) => JSON.parse(value));
}

app.get('/api/health', async (_req, res) => {
  try {
    await redis.ping();
    res.json({ ok: true, redis: 'connected' });
  } catch (error) {
    console.error('Health check failed:', error.message);
    res.status(503).json({ error: 'Task storage is unavailable. Check your Redis connection.' });
  }
});

app.get('/api/tasks', async (req, res) => {
  const user = userFrom(req.query.user);
  if (!user) return res.status(400).json({ error: 'Enter a name between 1 and 80 characters.' });
  try {
    res.json({ tasks: await listTasks(user) });
  } catch (error) {
    console.error('Could not load tasks:', error.message);
    res.status(503).json({ error: 'Could not load tasks. Check your Redis connection and try again.' });
  }
});

app.post('/api/extract', async (req, res) => {
  const user = userFrom(req.body?.user);
  const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim() : '';
  if (!user) return res.status(400).json({ error: 'Enter a name between 1 and 80 characters.' });
  if (notes.length < 8 || notes.length > 20000) {
    return res.status(400).json({ error: 'Meeting notes must be between 8 and 20,000 characters.' });
  }
  if (!gemini) {
    return res.status(503).json({ error: 'Gemini is not configured. Add your API key to GEMINI_API_KEY in .env and restart the server.' });
  }

  let parsed;
  try {
    const result = await gemini.models.generateContent({
      model,
      contents: `Extract only concrete action items from these meeting notes. Do not invent tasks, owners, or deadlines. If a person or deadline is not explicitly stated, use an empty string. Resolve relative dates using today's date (${new Date().toISOString().slice(0, 10)}). Return a deadline as YYYY-MM-DD. Use "todo" as the initial status for each new action item. If there are no actionable tasks, return an empty tasks array.\n\nMeeting notes:\n${notes}`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            tasks: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  description: { type: Type.STRING },
                  owner: { type: Type.STRING },
                  deadline: { type: Type.STRING },
                  status: { type: Type.STRING, enum: ['todo'] },
                },
                required: ['title', 'description', 'owner', 'deadline', 'status'],
              },
            },
          },
          required: ['tasks'],
        },
      },
    });
    parsed = JSON.parse(result.text);
    if (!Array.isArray(parsed.tasks)) throw new Error('Gemini returned an invalid task list.');
  } catch (error) {
    console.error('Task extraction failed:', error.message);
    return res.status(502).json({
      error: 'Could not extract action items. Check your Gemini API key/model and try again.',
    });
  }

  const tasks = parsed.tasks
      .map((task) => normalizeTask({
        ...task,
        deadline: isValidDate(task?.deadline) ? task.deadline : '',
      }))
      .filter(Boolean)
      .slice(0, 100)
      .map((task) => ({ id: crypto.randomUUID(), ...task, createdAt: new Date().toISOString() }));

  try {
    if (tasks.length) {
      const fields = Object.fromEntries(tasks.map((task) => [task.id, JSON.stringify(task)]));
      await redis.hSet(tasksKey(user), fields);
    }
    res.status(201).json({ tasks });
  } catch (error) {
    console.error('Could not save extracted tasks:', error.message);
    res.status(503).json({ error: 'Could not save tasks. Check your Redis connection and try again.' });
  }
});

app.patch('/api/tasks/:id', async (req, res) => {
  const user = userFrom(req.body?.user);
  if (!user) return res.status(400).json({ error: 'Enter a name between 1 and 80 characters.' });
  const task = normalizeTask(req.body);
  if (!task || !validStatuses.has(req.body?.status)) {
    return res.status(400).json({ error: 'Provide a task title and a valid status and deadline.' });
  }
  try {
    const key = tasksKey(user);
    const saved = await redis.hGet(key, req.params.id);
    if (!saved) return res.status(404).json({ error: 'Task not found in this workspace.' });
    const updatedTask = { ...JSON.parse(saved), ...task, updatedAt: new Date().toISOString() };
    await redis.hSet(key, req.params.id, JSON.stringify(updatedTask));
    res.json({ task: updatedTask });
  } catch (error) {
    console.error('Could not update task:', error.message);
    res.status(503).json({ error: 'Could not update task. Check your Redis connection and try again.' });
  }
});

const clientDist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../client/dist');
app.use(express.static(clientDist));
app.get('*', (_req, res) => res.sendFile(path.join(clientDist, 'index.html'), (error) => {
  if (error) res.status(404).json({ error: 'Frontend build not found. Run npm run build first.' });
}));

async function start() {
  await redis.connect();
  app.listen(port, () => {
    console.log(`Followthrough API listening on http://localhost:${port}`);
    if (!gemini) console.warn('GEMINI_API_KEY is empty. Add your key to .env to enable extraction.');
  });
}

start().catch((error) => {
  console.error('Could not start the server:', error.message);
  process.exitCode = 1;
});
