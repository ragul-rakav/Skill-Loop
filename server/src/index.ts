import 'dotenv/config';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { getDb } from './db.js';
import { seedDatabase } from './seed.js';
import { ensureRichDemoCatalog } from './richSeed.js';
import { apiRouter } from './routes.js';
import { attachRealtimeServer } from './realtime.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.set('trust proxy', 1);

// Ensure DB schema exists and seed sample data on first run
getDb();
seedDatabase();
ensureRichDemoCatalog();

const allowedOrigin = process.env.CLIENT_ORIGIN || 'http://localhost:5173';
app.use(
  cors({
    origin: (origin, cb) => {
      if (!origin || origin === allowedOrigin || origin.startsWith('http://localhost:')) {
        cb(null, true);
      } else {
        cb(null, false);
      }
    },
    credentials: true,
  })
);
app.use(cookieParser());
app.use(express.json({ limit: '3mb' }));

app.use('/api', apiRouter);

// Serve built client static assets when present (production single-server mode)
const clientDist = path.resolve(__dirname, '../../client/dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

const server = http.createServer(app);
attachRealtimeServer(server);

const port = Number(process.env.PORT || 4000);
server.listen(port, () => {
  console.log(`SkillLoop API & WebSocket server listening on http://localhost:${port}`);
});
