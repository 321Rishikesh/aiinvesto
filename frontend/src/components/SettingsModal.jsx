import React, { useState, useEffect } from 'react';
import { X, Save, Key, Database, Globe, HelpCircle } from 'lucide-react';

export default function SettingsModal({ onClose }) {
  const [settings, setSettings] = useState({
    geminiApiKey: '',
    openAiApiKey: '',
    tavilyApiKey: '',
    serperApiKey: '',
    isUsingMongo: false
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState({ text: '', type: '' });

  useEffect(() => {
    fetchSettings();
  }, []);

  const fetchSettings = async () => {
    try {
      const res = await fetch('/api/settings');
      const data = await res.json();
      setSettings(data);
    } catch (err) {
      console.error('Error fetching settings:', err);
      setMessage({ text: 'Failed to load settings.', type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setSettings(prev => ({
      ...prev,
      [name]: value
    }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMessage({ text: '', type: '' });
    
    try {
      const res = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          geminiApiKey: settings.geminiApiKey,
          openAiApiKey: settings.openAiApiKey,
          tavilyApiKey: settings.tavilyApiKey,
          serperApiKey: settings.serperApiKey
        })
      });
      const data = await res.json();
      if (data.success) {
        setMessage({ text: 'Settings saved successfully!', type: 'success' });
        setTimeout(() => {
          onClose();
        }, 1200);
      } else {
        setMessage({ text: data.error || 'Failed to save settings.', type: 'error' });
      }
    } catch (err) {
      console.error('Error saving settings:', err);
      setMessage({ text: 'Error saving settings.', type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-overlay">
      <div className="modal-content glass-panel">
        <div className="modal-header">
          <h2 className="modal-title logo" style={{ fontSize: '20px' }}>
            System <span>Configuration</span>
          </h2>
          <button className="close-btn" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        {loading ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', padding: '20px 0' }}>
            <div className="skeleton" style={{ height: '50px' }}></div>
            <div className="skeleton" style={{ height: '50px' }}></div>
            <div className="skeleton" style={{ height: '50px' }}></div>
          </div>
        ) : (
          <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            {message.text && (
              <div style={{
                padding: '12px 16px',
                borderRadius: '8px',
                fontSize: '13px',
                backgroundColor: message.type === 'success' ? 'rgba(16, 185, 129, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                color: message.type === 'success' ? '#34d399' : '#f87171',
                border: `1px solid ${message.type === 'success' ? 'rgba(16, 185, 129, 0.3)' : 'rgba(239, 68, 68, 0.3)'}`
              }}>
                {message.text}
              </div>
            )}

            <div className="form-group">
              <label className="form-label">
                <span>Google Gemini API Key</span>
                <Key size={14} style={{ color: 'var(--color-secondary)' }} />
              </label>
              <input
                type="password"
                name="geminiApiKey"
                className="form-input"
                placeholder={settings.geminiApiKey ? settings.geminiApiKey : "Enter Gemini API Key..."}
                value={settings.geminiApiKey.includes('...') ? '' : settings.geminiApiKey}
                onChange={handleChange}
              />
              <span className="form-hint">
                Recommended. Fast, cost-effective, and supports google search grounding natively. Supports gemini-1.5-flash.
              </span>
            </div>

            <div className="form-group">
              <label className="form-label">
                <span>OpenAI API Key (Optional)</span>
                <Key size={14} style={{ color: 'var(--color-primary)' }} />
              </label>
              <input
                type="password"
                name="openAiApiKey"
                className="form-input"
                placeholder={settings.openAiApiKey ? settings.openAiApiKey : "Enter OpenAI API Key..."}
                value={settings.openAiApiKey.includes('...') ? '' : settings.openAiApiKey}
                onChange={handleChange}
              />
              <span className="form-hint">
                Fallback LLM. If set, will run gpt-4o-mini instead of Gemini.
              </span>
            </div>

            <div className="form-group">
              <label className="form-label">
                <span>Tavily Search API Key (Optional)</span>
                <Globe size={14} style={{ color: '#60a5fa' }} />
              </label>
              <input
                type="password"
                name="tavilyApiKey"
                className="form-input"
                placeholder={settings.tavilyApiKey ? settings.tavilyApiKey : "Enter Tavily API Key..."}
                value={settings.tavilyApiKey.includes('...') ? '' : settings.tavilyApiKey}
                onChange={handleChange}
              />
              <span className="form-hint">
                Dedicated search engine for AI agents. If not provided, backend will fall back to free DuckDuckGo HTML scraping.
              </span>
            </div>

            <div className="form-group" style={{ display: 'none' }}>
              <label className="form-label">
                <span>Serper.dev API Key (Optional)</span>
              </label>
              <input
                type="password"
                name="serperApiKey"
                className="form-input"
                placeholder={settings.serperApiKey ? settings.serperApiKey : "Enter Serper API Key..."}
                value={settings.serperApiKey.includes('...') ? '' : settings.serperApiKey}
                onChange={handleChange}
              />
            </div>

            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '16px',
              borderRadius: '12px',
              background: 'rgba(255, 255, 255, 0.02)',
              border: '1px solid var(--border-color)',
              marginTop: '10px'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <Database size={16} style={{ color: settings.isUsingMongo ? 'var(--color-success)' : 'var(--color-warning)' }} />
                <div>
                  <div style={{ fontSize: '13px', fontWeight: '600' }}>Database Connection</div>
                  <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
                    {settings.isUsingMongo ? 'MongoDB Atlas / Local Server Active' : 'Offline - Using file_db fallback'}
                  </div>
                </div>
              </div>
              <span className={`decision-badge ${settings.isUsingMongo ? 'invest' : 'pass'}`}>
                {settings.isUsingMongo ? 'CONNECTED' : 'LOCAL FALLBACK'}
              </span>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '10px' }}>
              <button type="button" className="btn btn-secondary" onClick={onClose}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                <Save size={16} />
                {saving ? 'Saving...' : 'Save Settings'}
              </button>
            </div>

            <div style={{ textAlign: 'center', fontSize: '11px', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}>
              <HelpCircle size={12} />
              <span>Leave fields empty to run in offline Demo Mode.</span>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
