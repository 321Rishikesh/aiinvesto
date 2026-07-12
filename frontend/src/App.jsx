import React, { useState, useEffect, useRef } from 'react';
import { 
  Search, Settings, History, Plus, AlertCircle, 
  HelpCircle, Server, Terminal, ArrowRight, ShieldCheck, Trash2
} from 'lucide-react';
import confetti from 'canvas-confetti';
import SettingsModal from './components/SettingsModal';
import ReportDashboard from './components/ReportDashboard';

export default function App() {
  const [reports, setReports] = useState([]);
  const [activeReport, setActiveReport] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analyzingCompany, setAnalyzingCompany] = useState('');
  const [logs, setLogs] = useState([]);
  const [showSettings, setShowSettings] = useState(false);
  const [backendStatus, setBackendStatus] = useState({ online: false, db: 'checking' });
  const [errorMsg, setErrorMsg] = useState('');

  const terminalEndRef = useRef(null);
  const eventSourceRef = useRef(null);

  useEffect(() => {
    checkStatus();
    fetchReports();
    return () => {
      if (eventSourceRef.current) eventSourceRef.current.close();
    };
  }, []);

  // Scroll logs container to bottom when logs update
  useEffect(() => {
    if (terminalEndRef.current) {
      terminalEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [logs]);

  const checkStatus = async () => {
    try {
      const res = await fetch('/api/status');
      const data = await res.json();
      setBackendStatus({ online: data.status === 'online', db: data.database });
    } catch (e) {
      setBackendStatus({ online: false, db: 'offline' });
    }
  };

  const fetchReports = async () => {
    try {
      const res = await fetch('/api/reports');
      const data = await res.json();
      if (Array.isArray(data)) {
        setReports(data);
      }
    } catch (e) {
      console.error('Error fetching reports:', e);
    }
  };

  const handleSearchSubmit = (e) => {
    if (e) e.preventDefault();
    if (!searchQuery.trim()) return;
    startResearch(searchQuery.trim());
  };

  const handleSuggestionClick = (companyName) => {
    setSearchQuery(companyName);
    startResearch(companyName);
  };

  const startResearch = (companyName, refresh = false) => {
    if (isAnalyzing) return;
    
    setIsAnalyzing(true);
    setAnalyzingCompany(companyName);
    setActiveReport(null);
    setLogs([]);
    setErrorMsg('');
    
    const formattedTime = () => new Date().toLocaleTimeString();

    // Close any prior source
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
    }

    // Connect to Server Sent Events
    const url = `/api/research?company=${encodeURIComponent(companyName)}` + (refresh ? '&refresh=true' : '');
    const es = new EventSource(url);
    eventSourceRef.current = es;

    // Log start local step
    setLogs([
      { time: formattedTime(), text: 'Establishing pipeline connection to research servers...', type: 'info' }
    ]);

    es.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data);
        const logTime = formattedTime();

        // Push new logs
        setLogs(prev => [
          ...prev,
          { 
            time: logTime, 
            text: payload.message, 
            type: payload.status === 'ERROR' ? 'error' : payload.status === 'COMPLETE' ? 'success' : 'info' 
          }
        ]);

        if (payload.status === 'SAVED' && payload.data) {
          // Complete! Set the final report
          setActiveReport(payload.data);
          setIsAnalyzing(false);
          es.close();
          fetchReports(); // Refresh history sidebar

          // Nice celebration if recommended to INVEST!
          if (payload.data.decision === 'INVEST') {
            confetti({
              particleCount: 120,
              spread: 70,
              origin: { y: 0.6 },
              colors: ['#10b981', '#34d399', '#06b6d4', '#8b5cf6']
            });
          }
        } else if (payload.status === 'ERROR') {
          setErrorMsg(payload.message);
          setIsAnalyzing(false);
          es.close();
        }
      } catch (err) {
        console.error('Failed to parse SSE payload:', err);
      }
    };

    es.onerror = (err) => {
      console.error('EventSource encountered an error:', err);
      setLogs(prev => [
        ...prev,
        { time: formattedTime(), text: 'Connection lost or server interrupted.', type: 'error' }
      ]);
      setErrorMsg('The research connection was terminated unexpectedly.');
      setIsAnalyzing(false);
      es.close();
    };
  };

  const loadReport = async (id) => {
    try {
      setActiveReport(null);
      setIsAnalyzing(false);
      setErrorMsg('');
      const res = await fetch(`/api/reports/${id}`);
      const data = await res.json();
      if (!data.error) {
        setActiveReport(data);
      } else {
        setErrorMsg('Report not found');
      }
    } catch (e) {
      console.error('Error loading report:', e);
      setErrorMsg('Failed to load report.');
    }
  };

  const deleteReport = async (id) => {
    if (!window.confirm('Are you sure you want to delete this research report from history?')) return;
    try {
      const res = await fetch(`/api/reports/${id}`, { method: 'DELETE' });
      const data = await res.json();
      if (data.success) {
        if (activeReport && (activeReport._id === id || activeReport.id === id)) {
          setActiveReport(null);
        }
        fetchReports();
      }
    } catch (e) {
      console.error('Error deleting report:', e);
    }
  };

  const resetToHome = () => {
    setActiveReport(null);
    setIsAnalyzing(false);
    setSearchQuery('');
    setErrorMsg('');
  };

  return (
    <div className="app-container">
      {/* Sidebar - Historical Reports */}
      <aside className="sidebar">
        <div className="sidebar-header">
          <div className="logo" onClick={resetToHome} style={{ cursor: 'pointer' }}>
            📊 AI<span>vesto</span>
          </div>
          <button 
            className="btn btn-secondary" 
            style={{ padding: '6px', borderRadius: '8px' }} 
            onClick={() => setShowSettings(true)}
            title="Configure API Keys"
          >
            <Settings size={18} />
          </button>
        </div>

        <div style={{ padding: '16px 16px 8px 16px' }}>
          <button className="btn btn-primary" style={{ width: '100%' }} onClick={resetToHome}>
            <Plus size={16} /> New Analysis
          </button>
        </div>

        <div className="history-section">
          <div className="section-label">Research History</div>
          <div className="history-list">
            {reports.map((rep) => {
              const id = rep._id || rep.id;
              const isActive = activeReport && (activeReport._id === id || activeReport.id === id);
              return (
                <div 
                  key={id} 
                  className={`history-item ${isActive ? 'active' : ''}`}
                  onClick={() => loadReport(id)}
                >
                  <div className="history-item-info">
                    <div className="history-name">{rep.companyName}</div>
                    <div className="history-meta">
                      <span className={`decision-badge ${rep.decision.toLowerCase()}`}>
                        {rep.decision}
                      </span>
                      <span>{rep.score}%</span>
                    </div>
                  </div>
                  <button 
                    className="delete-btn" 
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteReport(id);
                    }}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              );
            })}
            {reports.length === 0 && (
              <div style={{ padding: '20px 8px', color: 'var(--text-muted)', fontSize: '13px', textAlign: 'center' }}>
                No completed analyses yet. Start one to build history!
              </div>
            )}
          </div>
        </div>

        <div className="sidebar-footer">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '11px', color: 'var(--text-muted)' }}>
            <span>Workspace Status</span>
            <span>v1.0.0</span>
          </div>
          <div className="status-badge" style={{ justifyContent: 'center' }}>
            <span className={`status-dot ${backendStatus.online ? 'online' : 'offline'}`}></span>
            <span>API Server: {backendStatus.online ? 'ONLINE' : 'OFFLINE'}</span>
          </div>
        </div>
      </aside>

      {/* Main content body */}
      <main className="main-content">
        <header className="top-bar">
          <div className="top-bar-title">
            {isAnalyzing ? (
              <span>Researching: <span className="progress-company">{analyzingCompany}</span></span>
            ) : activeReport ? (
              <span>Analysis Dossier: <span className="progress-company">{activeReport.companyName}</span></span>
            ) : (
              <span>Intelligence Terminal</span>
            )}
          </div>
          
          <div className="top-bar-actions">
            <div className="status-badge">
              <Server size={13} style={{ color: backendStatus.db === 'mongodb' ? 'var(--color-success)' : 'var(--color-warning)' }} />
              <span>Storage: {backendStatus.db === 'mongodb' ? 'MongoDB' : 'Local Mock File'}</span>
            </div>
            
            <div className="status-badge">
              <ShieldCheck size={13} style={{ color: 'var(--color-secondary)' }} />
              <span>Secured Engine</span>
            </div>
          </div>
        </header>

        <div className="content-body">
          {errorMsg && !isAnalyzing && (
            <div style={{
              maxWidth: '680px',
              margin: '0 auto 24px auto',
              width: '100%',
              padding: '16px 20px',
              backgroundColor: 'rgba(239, 68, 68, 0.12)',
              color: '#f87171',
              border: '1.5px solid rgba(239, 68, 68, 0.25)',
              borderRadius: '16px',
              display: 'flex',
              alignItems: 'center',
              gap: '12px'
            }}>
              <AlertCircle size={20} style={{ flexShrink: 0 }} />
              <div>
                <strong style={{ display: 'block', fontSize: '14px', marginBottom: '2px' }}>Analysis Interrupted</strong>
                <span style={{ fontSize: '13px' }}>{errorMsg}</span>
              </div>
            </div>
          )}

          {/* Core Content Switching */}
          {isAnalyzing ? (
            /* Analyzing Screen */
            <div className="progress-container glass-panel">
              <div className="progress-header">
                <div className="progress-title">
                  Investigating <span className="progress-company">{analyzingCompany}</span>
                </div>
                <div className="search-subtitle">
                  AI Agent is executing dynamic web search tasks, crawling financial spreadsheets, and weighting risk factors...
                </div>
              </div>

              <div className="spinner-wrapper">
                <div className="outer-spinner"></div>
                <div className="inner-spinner"></div>
              </div>

              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px', fontSize: '13px', fontWeight: '600', color: 'var(--color-secondary)' }}>
                  <Terminal size={14} /> Agent Execution Logs
                </div>
                
                <div className="terminal-logs">
                  {logs.map((log, index) => (
                    <div key={index} className="log-entry">
                      <span className="log-time">[{log.time}]</span>
                      <span className="log-arrow">&gt;&gt;</span>
                      <span className={`log-text ${
                        index === logs.length - 1 && log.type === 'info' ? 'active' : ''
                      } ${log.type === 'success' ? 'success' : ''} ${log.type === 'error' ? 'error' : ''}`}>
                        {log.text}
                      </span>
                    </div>
                  ))}
                  <div ref={terminalEndRef} />
                </div>
              </div>
            </div>
          ) : activeReport ? (
            /* Report Result Dashboard */
            <ReportDashboard 
              report={activeReport} 
              onDelete={deleteReport} 
              onRerun={(name) => startResearch(name, true)} 
            />
          ) : (
            /* Home Search Screen */
            <div className="search-container">
              <div>
                <h1 className="search-title">
                  Smart Investment<br />
                  <span>Research Agent</span>
                </h1>
                <p className="search-subtitle" style={{ marginTop: '16px' }}>
                  Input a company name or stock ticker. The agent will fetch real-time web news, evaluate margins and valuations, audit business risks, and output a high-conviction decision.
                </p>
              </div>

              <form onSubmit={handleSearchSubmit} className="search-form">
                <div className="search-input-wrapper">
                  <Search className="search-icon-input" size={20} />
                  <input
                    type="text"
                    className="search-input"
                    placeholder="Enter company name (e.g. Nvidia, Tesla, Microsoft, Reliance)..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                  <button type="submit" className="btn btn-primary search-submit-btn">
                    Analyze <ArrowRight size={14} />
                  </button>
                </div>
              </form>

              <div className="suggestions-box">
                <span style={{ fontSize: '13px', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  Try suggestions:
                </span>
                <button className="suggestion-chip" onClick={() => handleSuggestionClick('Nvidia')}>
                  Nvidia
                </button>
                <button className="suggestion-chip" onClick={() => handleSuggestionClick('Tesla')}>
                  Tesla
                </button>
                <button className="suggestion-chip" onClick={() => handleSuggestionClick('Apple')}>
                  Apple
                </button>
                <button className="suggestion-chip" onClick={() => handleSuggestionClick('Microsoft')}>
                  Microsoft
                </button>
              </div>

              <div className="workflow-section">
                <div className="workflow-title">Orchestrated Agentic Workflow</div>
                <div className="workflow-steps">
                  <div className="workflow-step">
                    <div className="workflow-step-num">01</div>
                    <div className="workflow-step-title">Web Search</div>
                    <div className="workflow-step-desc">Targeted crawling of recent earnings reports, filings, and public news sentiment.</div>
                  </div>
                  <div className="workflow-step">
                    <div className="workflow-step-num">02</div>
                    <div className="workflow-step-title">Financial Audit</div>
                    <div className="workflow-step-desc">Analysis of multiples (P/E, gross margins, growth rate, and leverage coefficients).</div>
                  </div>
                  <div className="workflow-step">
                    <div className="workflow-step-num">03</div>
                    <div className="workflow-step-title">Risk Assessment</div>
                    <div className="workflow-step-desc">Evaluating competitive pressures, macroeconomic hazards, and litigation risk.</div>
                  </div>
                  <div className="workflow-step">
                    <div className="workflow-step-num">04</div>
                    <div className="workflow-step-title">VC Decision</div>
                    <div className="workflow-step-desc">Generating numerical investment score (0-100) and firm BUY/PASS recommendations.</div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Settings Modal Config Overlay */}
      {showSettings && (
        <SettingsModal onClose={() => {
          setShowSettings(false);
          checkStatus(); // Re-verify status post settings update
        }} />
      )}
    </div>
  );
}
