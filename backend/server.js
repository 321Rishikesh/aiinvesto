import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { connectDatabase, db } from './db.js';
import { runResearchAgent } from './agent.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

// Log incoming requests
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
  next();
});

// SSE Research streaming endpoint
app.get('/api/research', async (req, res) => {
  const company = req.query.company;
  if (!company) {
    return res.status(400).json({ error: 'Company query parameter is required.' });
  }

  // Setup SSE Headers
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.flushHeaders(); // Establish connection immediately

  console.log(`Starting investment research stream for: ${company}`);

  let isClosed = false;
  req.on('close', () => {
    console.log(`Client closed research connection for: ${company}`);
    isClosed = true;
  });

  const sendEvent = (status, message, data = null) => {
    if (isClosed) return;
    res.write(`data: ${JSON.stringify({ status, message, data })}\n\n`);
  };

  try {
    const refresh = req.query.refresh === 'true';

    // 1. Fetch settings (API Keys)
    const settings = await db.settings.get();

    // Check for cached report in DB
    if (!refresh) {
      const reportsList = await db.reports.find();
      const ONE_DAY_MS = 24 * 60 * 60 * 1000;
      const cached = reportsList.find(r => 
        r.companyName.toLowerCase() === company.toLowerCase() &&
        (new Date() - new Date(r.createdAt)) < ONE_DAY_MS
      );

      if (cached) {
        console.log(`Found cached report for "${company}". Streaming rapidly...`);
        const steps = [
          { status: 'START_RESEARCH', message: `Initializing intelligence gathering for "${cached.companyName}"...` },
          { status: 'SEARCHING_DATA', message: 'Searching financials, competitor analysis, and business risks in parallel...' },
          { status: 'ANALYZING_DATA', message: `Synthesizing context from ${cached.sources ? cached.sources.length : 0} global data sources...` },
          { status: 'RUNNING_DECISION_ENGINE', message: 'Calculating risk weights and running qualitative decision engine...' },
          { status: 'GENERATING_REPORT', message: 'Authoring deep-dive research dossier & compiling verdict...' },
          { status: 'FETCHING_STOCK_DATA', message: `Retrieving real-time stock details for ${cached.ticker}...` }
        ];

        for (const step of steps) {
          if (isClosed) break;
          sendEvent(step.status, step.message);
          await new Promise(r => setTimeout(r, 150));
        }

        if (!isClosed) {
          sendEvent('COMPLETE', 'Research complete! Rendering dashboard (loaded from cache)...', cached);
          sendEvent('SAVED', 'Report loaded from cache.', cached);
        }
        return;
      }
    }

    // 2. Run agent
    const reportData = await runResearchAgent(company, settings, (progress) => {
      sendEvent(progress.status, progress.message, progress.data);
    });

    // 3. Save report to DB (Mongoose or fallback file database)
    const savedReport = await db.reports.create(reportData);
    console.log(`Saved research report with ID: ${savedReport._id || savedReport.id}`);

    // Send final complete event with DB object (contains ID)
    sendEvent('SAVED', 'Report saved to database.', savedReport);
  } catch (err) {
    console.error('Error during research agent execution:', err);
    sendEvent('ERROR', err.message || 'An internal error occurred during analysis.');
  } finally {
    res.end();
  }
});

// Get all reports from history
app.get('/api/reports', async (req, res) => {
  try {
    const list = await db.reports.find();
    res.json(list);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get a single report
app.get('/api/reports/:id', async (req, res) => {
  try {
    const report = await db.reports.findById(req.params.id);
    if (!report) {
      return res.status(404).json({ error: 'Report not found' });
    }
    res.json(report);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Delete a report
app.delete('/api/reports/:id', async (req, res) => {
  try {
    const result = await db.reports.deleteOne({ _id: req.params.id });
    res.json({ success: true, deletedCount: result.deletedCount });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get current configuration (with API keys masked)
app.get('/api/settings', async (req, res) => {
  try {
    const settings = await db.settings.get();
    
    // Mask keys for security
    const maskKey = (key) => {
      if (!key) return '';
      if (key.length <= 8) return '********';
      return `${key.substring(0, 4)}...${key.substring(key.length - 4)}`;
    };

    res.json({
      geminiApiKey: maskKey(settings.geminiApiKey),
      openAiApiKey: maskKey(settings.openAiApiKey),
      tavilyApiKey: maskKey(settings.tavilyApiKey),
      serperApiKey: maskKey(settings.serperApiKey),
      isUsingMongo: db.isUsingMongo()
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Save settings configuration
app.post('/api/settings', async (req, res) => {
  try {
    const { geminiApiKey, openAiApiKey, tavilyApiKey, serperApiKey } = req.body;
    const currentSettings = await db.settings.get();

    // Only update if key was provided and not a masked representation
    const updateData = {};
    if (geminiApiKey !== undefined && !geminiApiKey.includes('...')) {
      updateData.geminiApiKey = geminiApiKey;
    }
    if (openAiApiKey !== undefined && !openAiApiKey.includes('...')) {
      updateData.openAiApiKey = openAiApiKey;
    }
    if (tavilyApiKey !== undefined && !tavilyApiKey.includes('...')) {
      updateData.tavilyApiKey = tavilyApiKey;
    }
    if (serperApiKey !== undefined && !serperApiKey.includes('...')) {
      updateData.serperApiKey = serperApiKey;
    }

    await db.settings.update(updateData);
    res.json({ success: true, message: 'Settings updated successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Global health status
app.get('/api/status', (req, res) => {
  res.json({
    status: 'online',
    database: db.isUsingMongo() ? 'mongodb' : 'local-json-fallback',
    timestamp: new Date()
  });
});

// Initialize database and start listening
const startServer = async () => {
  console.log('Connecting to database...');
  await connectDatabase();
  
  const server = app.listen(PORT, () => {
    console.log(`Backend server running on port: ${PORT}`);
  });

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.error(`\nERROR: Port ${PORT} is already in use.`);
      console.error(`Please check if another instance of the backend is already running.`);
      console.error(`You can terminate the existing process or change the PORT in backend/.env file.\n`);
      process.exit(1);
    } else {
      console.error('Server error:', err);
    }
  });
};

startServer();
