import mongoose from 'mongoose';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MOCK_DB_FILE = path.join(__dirname, 'mock_db.json');

// Initialize local mock DB if file doesn't exist
if (!fs.existsSync(MOCK_DB_FILE)) {
  fs.writeFileSync(MOCK_DB_FILE, JSON.stringify({ reports: [], settings: {} }, null, 2));
}

// Mongoose Schemas
const reportSchema = new mongoose.Schema({
  companyName: { type: String, required: true },
  ticker: { type: String, default: 'N/A' },
  score: { type: Number, required: true },
  decision: { type: String, enum: ['INVEST', 'PASS'], required: true },
  summary: { type: String, required: true },
  pros: [{ type: String }],
  cons: [{ type: String }],
  details: {
    verdict: { type: String, required: true },
    financials: { type: String, required: true },
    risks: { type: String, required: true },
    sentiment: { type: String, required: true }
  },
  metrics: { type: mongoose.Schema.Types.Mixed, default: {} },
  sources: [{ type: String }],
  createdAt: { type: Date, default: Date.now }
});

const settingsSchema = new mongoose.Schema({
  key: { type: String, default: 'global_settings' },
  geminiApiKey: { type: String, default: '' },
  openAiApiKey: { type: String, default: '' },
  tavilyApiKey: { type: String, default: '' },
  serperApiKey: { type: String, default: '' }
});

let ReportModel;
let SettingsModel;
let isMongoConnected = false;

export async function connectDatabase(customUri = null) {
  const uri = customUri || process.env.MONGODB_URI;

  if (!uri) {
    console.warn(`WARNING: No MongoDB URI provided. Falling back to local file database at: ${MOCK_DB_FILE}`);
    isMongoConnected = false;
    return false;
  }

  try {
    // 3-second timeout for rapid fallback
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 3000
    });
    console.log(`Successfully connected to MongoDB at: ${uri}`);
    isMongoConnected = true;

    ReportModel = mongoose.model('Report', reportSchema);
    SettingsModel = mongoose.model('Settings', settingsSchema);

    return true;
  } catch (err) {
    console.warn(`WARNING: Failed to connect to MongoDB (${err.message}). Falling back to local file database at: ${MOCK_DB_FILE}`);
    isMongoConnected = false;
    return false;
  }
}

// Database Helpers (polymorphic between Mongoose and Mock JSON file)
export const db = {
  isUsingMongo: () => isMongoConnected,

  reports: {
    async find() {
      if (isMongoConnected) {
        return await ReportModel.find().sort({ createdAt: -1 });
      } else {
        const data = JSON.parse(fs.readFileSync(MOCK_DB_FILE, 'utf8'));
        // Sort descending by date
        return [...data.reports].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      }
    },

    async findById(id) {
      if (isMongoConnected) {
        return await ReportModel.findById(id);
      } else {
        const data = JSON.parse(fs.readFileSync(MOCK_DB_FILE, 'utf8'));
        return data.reports.find(r => r._id === id) || null;
      }
    },

    async create(reportData) {
      if (isMongoConnected) {
        const report = new ReportModel(reportData);
        return await report.save();
      } else {
        const data = JSON.parse(fs.readFileSync(MOCK_DB_FILE, 'utf8'));
        const newReport = {
          _id: Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15),
          createdAt: new Date().toISOString(),
          ...reportData
        };
        data.reports.push(newReport);
        fs.writeFileSync(MOCK_DB_FILE, JSON.stringify(data, null, 2));
        return newReport;
      }
    },

    async deleteOne({ _id }) {
      if (isMongoConnected) {
        return await ReportModel.deleteOne({ _id });
      } else {
        const data = JSON.parse(fs.readFileSync(MOCK_DB_FILE, 'utf8'));
        const initialLen = data.reports.length;
        data.reports = data.reports.filter(r => r._id !== _id);
        fs.writeFileSync(MOCK_DB_FILE, JSON.stringify(data, null, 2));
        return { deletedCount: initialLen - data.reports.length };
      }
    }
  },

  settings: {
    async get() {
      const isPlaceholder = (val) => {
        if (!val) return true;
        const v = val.trim().toLowerCase();
        return v === '' || v.includes('your_') || v.includes('placeholder') || v.includes('api_key_here');
      };

      if (isMongoConnected) {
        let settings = await SettingsModel.findOne({ key: 'global_settings' });
        if (!settings) {
          settings = new SettingsModel({
            key: 'global_settings',
            geminiApiKey: process.env.GEMINI_API_KEY || '',
            openAiApiKey: process.env.OPENAI_API_KEY || '',
            tavilyApiKey: process.env.TAVILY_API_KEY || '',
            serperApiKey: process.env.SERPER_API_KEY || ''
          });
          await settings.save();
        } else {
          // Sync keys from .env if they are empty/placeholders in DB but set in .env
          let updated = false;
          if (isPlaceholder(settings.geminiApiKey) && process.env.GEMINI_API_KEY && !isPlaceholder(process.env.GEMINI_API_KEY)) {
            settings.geminiApiKey = process.env.GEMINI_API_KEY;
            updated = true;
          }
          if (isPlaceholder(settings.openAiApiKey) && process.env.OPENAI_API_KEY && !isPlaceholder(process.env.OPENAI_API_KEY)) {
            settings.openAiApiKey = process.env.OPENAI_API_KEY;
            updated = true;
          }
          if (isPlaceholder(settings.tavilyApiKey) && process.env.TAVILY_API_KEY && !isPlaceholder(process.env.TAVILY_API_KEY)) {
            settings.tavilyApiKey = process.env.TAVILY_API_KEY;
            updated = true;
          }
          if (isPlaceholder(settings.serperApiKey) && process.env.SERPER_API_KEY && !isPlaceholder(process.env.SERPER_API_KEY)) {
            settings.serperApiKey = process.env.SERPER_API_KEY;
            updated = true;
          }
          if (updated) {
            await settings.save();
          }
        }
        return settings;
      } else {
        const data = JSON.parse(fs.readFileSync(MOCK_DB_FILE, 'utf8'));
        if (!data.settings) {
          data.settings = {};
          fs.writeFileSync(MOCK_DB_FILE, JSON.stringify(data, null, 2));
        }

        const geminiApiKey = !isPlaceholder(data.settings.geminiApiKey) ? data.settings.geminiApiKey : (process.env.GEMINI_API_KEY || '');
        const openAiApiKey = !isPlaceholder(data.settings.openAiApiKey) ? data.settings.openAiApiKey : (process.env.OPENAI_API_KEY || '');
        const tavilyApiKey = !isPlaceholder(data.settings.tavilyApiKey) ? data.settings.tavilyApiKey : (process.env.TAVILY_API_KEY || '');
        const serperApiKey = !isPlaceholder(data.settings.serperApiKey) ? data.settings.serperApiKey : (process.env.SERPER_API_KEY || '');

        return {
          geminiApiKey,
          openAiApiKey,
          tavilyApiKey,
          serperApiKey
        };
      }
    },

    async update(settingsData) {
      if (isMongoConnected) {
        return await SettingsModel.findOneAndUpdate(
          { key: 'global_settings' },
          { $set: settingsData },
          { new: true, upsert: true }
        );
      } else {
        const data = JSON.parse(fs.readFileSync(MOCK_DB_FILE, 'utf8'));
        data.settings = { ...data.settings, ...settingsData };
        fs.writeFileSync(MOCK_DB_FILE, JSON.stringify(data, null, 2));
        return data.settings;
      }
    }
  }
};
