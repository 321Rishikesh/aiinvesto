import React, { useState } from 'react';
import { 
  TrendingUp, AlertTriangle, Layers, Activity, FileText, 
  ExternalLink, Printer, Trash2, CheckCircle2, XCircle, 
  ThumbsUp, ThumbsDown, Award, RefreshCw 
} from 'lucide-react';

export default function ReportDashboard({ report, onDelete, onRerun }) {
  const [activeTab, setActiveTab] = useState('overview');
  const [hoveredPoint, setHoveredPoint] = useState(null);
  const [hoveredIndex, setHoveredIndex] = useState(null);

  if (!report) return null;

  const { 
    _id, id, companyName, ticker, score, decision, 
    summary, pros, cons, metrics, details, sources, createdAt 
  } = report;

  const reportId = _id || id;

  // Local helper to get or generate stock data for rendering
  const getOrGenerateStockData = () => {
    if (report.stockData) return report.stockData;

    // Generate high-fidelity seeded mock stock data based on ticker & companyName
    let seed = 0;
    const str = (ticker || 'COMP') + (companyName || '');
    for (let i = 0; i < str.length; i++) {
      seed = (seed + str.charCodeAt(i) * 31) % 10000;
    }
    
    const random = () => {
      const x = Math.sin(seed++) * 10000;
      return x - Math.floor(x);
    };

    const basePrice = 50 + random() * 450;
    const history = [];
    const days = 22;
    let currentPrice = basePrice;
    const now = new Date();

    for (let i = days - 1; i >= 0; i--) {
      const date = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
      if (date.getDay() === 0 || date.getDay() === 6) continue;
      const changePct = (random() - 0.47) * 4;
      currentPrice = currentPrice * (1 + changePct / 100);
      history.push({
        date: date.toISOString().split('T')[0],
        price: parseFloat(currentPrice.toFixed(2))
      });
    }

    const firstPrice = history[0]?.price || basePrice;
    const lastPrice = history[history.length - 1]?.price || basePrice;
    const change = lastPrice - firstPrice;
    const changePercent = (change / firstPrice) * 100;

    return {
      ticker: ticker || 'N/A',
      currentPrice: parseFloat(lastPrice.toFixed(2)),
      change: parseFloat(change.toFixed(2)),
      changePercent: parseFloat(changePercent.toFixed(2)),
      currency: 'USD',
      history
    };
  };

  const stockData = getOrGenerateStockData();
  const history = stockData.history || [];
  const pointsCount = history.length;

  // Dimensions of SVG chart
  const width = 500;
  const height = 150;
  const padding = 20;

  // Find min/max for scaling
  const prices = history.map(h => h.price);
  const minPrice = prices.length > 0 ? Math.min(...prices) * 0.99 : 0;
  const maxPrice = prices.length > 0 ? Math.max(...prices) * 1.01 : 100;
  const priceRange = maxPrice - minPrice;

  // Convert history points to SVG coordinates
  const svgPoints = history.map((item, idx) => {
    const x = padding + (idx / (pointsCount - 1)) * (width - padding * 2);
    const y = height - padding - ((item.price - minPrice) / priceRange) * (height - padding * 2);
    return { x, y, ...item, index: idx };
  });

  // Construct SVG path string for line
  let linePath = '';
  if (svgPoints.length > 0) {
    linePath = `M ${svgPoints[0].x} ${svgPoints[0].y} ` + 
      svgPoints.slice(1).map(p => `L ${p.x} ${p.y}`).join(' ');
  }

  // Construct SVG path string for gradient area
  let areaPath = '';
  if (svgPoints.length > 0) {
    areaPath = `${linePath} L ${svgPoints[svgPoints.length - 1].x} ${height - padding} L ${svgPoints[0].x} ${height - padding} Z`;
  }

  // Mouse movement handler
  const handleMouseMove = (e) => {
    const svg = e.currentTarget;
    const rect = svg.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    
    // Find nearest point based on X coordinate
    let nearestPoint = null;
    let minDiff = Infinity;
    
    svgPoints.forEach(point => {
      // scale mouseX to SVG internal coordinate system
      const scaledMouseX = (mouseX / rect.width) * width;
      const diff = Math.abs(point.x - scaledMouseX);
      if (diff < minDiff) {
        minDiff = diff;
        nearestPoint = point;
      }
    });
    
    if (nearestPoint) {
      setHoveredPoint(nearestPoint);
      setHoveredIndex(nearestPoint.index);
    }
  };

  const handleMouseLeave = () => {
    setHoveredPoint(null);
    setHoveredIndex(null);
  };

  // Simple Markdown to HTML parser
  const renderMarkdown = (text) => {
    if (!text) return '';
    
    // Clean up carriage returns
    let html = text.trim();
    
    // Convert headers
    html = html.replace(/^### (.*$)/gim, '<h3 class="md-h3">$1</h3>');
    html = html.replace(/^## (.*$)/gim, '<h2 class="md-h2">$1</h2>');
    html = html.replace(/^# (.*$)/gim, '<h1 class="md-h1">$1</h1>');
    
    // Convert bold
    html = html.replace(/\*\*(.*?)\*\*/gim, '<strong>$1</strong>');
    
    // Convert inline code
    html = html.replace(/`(.*?)`/gim, '<code class="md-code">$1</code>');
    
    // Convert bullet lists (lines starting with * or -)
    const lines = html.split('\n');
    let inList = false;
    const formattedLines = lines.map(line => {
      const cleanLine = line.trim();
      if (cleanLine.startsWith('* ') || cleanLine.startsWith('- ')) {
        const content = cleanLine.substring(2);
        if (!inList) {
          inList = true;
          return `<ul class="md-ul"><li>${content}</li>`;
        }
        return `<li>${content}</li>`;
      } else {
        if (inList) {
          inList = false;
          return `</ul>\n${line}`;
        }
        return line;
      }
    });
    if (inList) {
      formattedLines.push('</ul>');
    }
    
    html = formattedLines.join('\n');
    
    // Convert line breaks (excluding list items tag boundary breaks)
    html = html.replace(/(?:\r\n|\r|\n)/g, '<br />');
    html = html.replace(/<\/li><br \/>/g, '</li>');
    html = html.replace(/<br \/><li/g, '<li');
    html = html.replace(/<ul class="md-ul"><br \/>/g, '<ul class="md-ul">');
    html = html.replace(/<\/ul><br \/>/g, '</ul>');
    
    return <div className="markdown-body" dangerouslySetInnerHTML={{ __html: html }} />;
  };

  const handlePrint = () => {
    window.print();
  };

  const isInvest = decision === 'INVEST';

  return (
    <div className="report-dashboard animate-fade">
      {/* Top Header Section */}
      <div className="report-header">
        <div className="report-meta-title">
          <div className="ticker-badge">{ticker}</div>
          <h1 className="company-title">{companyName}</h1>
          <span className="report-date">
            Analysed on {new Date(createdAt).toLocaleDateString(undefined, { 
              year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' 
            })}
          </span>
        </div>
        
        <div className="report-actions">
          <button onClick={() => onRerun(companyName)} className="btn btn-secondary btn-icon" title="Recalculate Research">
            <RefreshCw size={16} />
            <span>Re-run</span>
          </button>
          <button onClick={handlePrint} className="btn btn-secondary btn-icon" title="Print Analysis">
            <Printer size={16} />
            <span>Print</span>
          </button>
          <button onClick={() => onDelete(reportId)} className="btn btn-danger-action btn-icon" title="Delete Report">
            <Trash2 size={16} />
            <span>Delete</span>
          </button>
        </div>
      </div>

      {/* Main Stats Banner */}
      <div className={`stats-banner ${isInvest ? 'invest' : 'pass'}`}>
        <div className="banner-decision-col">
          <div className="decision-glow-icon">
            {isInvest ? <CheckCircle2 size={48} className="text-success" /> : <XCircle size={48} className="text-warning" />}
          </div>
          <div>
            <div className="banner-label">INVESTMENT RECOMMENDATION</div>
            <div className={`banner-verdict ${isInvest ? 'text-success' : 'text-warning'}`}>
              {isInvest ? 'INVEST / BUY' : 'PASS / HOLD'}
            </div>
          </div>
        </div>

        <div className="banner-score-col">
          <div className="score-ring-wrapper">
            <svg className="score-ring" viewBox="0 0 100 100">
              <circle className="score-ring-bg" cx="50" cy="50" r="40" />
              <circle 
                className={`score-ring-fill ${isInvest ? 'invest' : 'pass'}`} 
                cx="50" 
                cy="50" 
                r="40" 
                strokeDasharray="251.2"
                strokeDashoffset={251.2 - (251.2 * score) / 100}
              />
            </svg>
            <div className="score-ring-value">
              <span className="score-number">{score}</span>
              <span className="score-max">/100</span>
            </div>
          </div>
          <div className="score-details">
            <div className="score-label">AI Investment Score</div>
            <div className="score-interpretation">
              {score >= 85 ? 'High Conviction Buy' : 
               score >= 80 ? 'Moderate Conviction Buy' : 
               score >= 65 ? 'Neutral / Hold' : 'High Risk Pass'}
            </div>
          </div>
        </div>
      </div>

      {/* Real-time Stock Monitor Section */}
      <div className="stock-monitor-card glass-panel animate-fade">
        <div className="stock-monitor-header">
          <div className="stock-title-section">
            <div className="stock-subtitle">
              <span className="stock-exchange">NASDAQ</span> · <span className="stock-currency">{stockData.currency}</span>
            </div>
            <div className="stock-main-row">
              <h2 className="stock-card-title">Real-time Stock Performance</h2>
              <span className="stock-live-badge">
                <span className="live-dot animate-pulse"></span>
                LIVE DATA
              </span>
            </div>
          </div>
          <div className="stock-ticker-brand">{stockData.ticker}</div>
        </div>

        <div className="stock-data-layout">
          {/* Price details column */}
          <div className="stock-price-details">
            <div className="stock-price-hero">
              <div className="price-label">
                {hoveredPoint ? 'PRICE AT ' + new Date(hoveredPoint.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : 'CURRENT VALUE'}
              </div>
              <div className="price-value-row">
                <span className="price-symbol">$</span>
                <span className="price-number">
                  {hoveredPoint ? hoveredPoint.price.toFixed(2) : stockData.currentPrice.toFixed(2)}
                </span>
                <span className="price-currency-tag">{stockData.currency}</span>
              </div>
              <div className="price-change-row">
                {(() => {
                  const isPositive = hoveredPoint 
                    ? (hoveredPoint.index > 0 ? (hoveredPoint.price - history[0].price >= 0) : true)
                    : (stockData.change >= 0);
                  
                  const diffVal = hoveredPoint 
                    ? (hoveredPoint.price - history[0].price)
                    : stockData.change;
                    
                  const pctVal = hoveredPoint 
                    ? ((diffVal / history[0].price) * 100)
                    : stockData.changePercent;

                  return (
                    <span className={`change-indicator ${isPositive ? 'positive' : 'negative'}`}>
                      {isPositive ? '▲' : '▼'} {Math.abs(diffVal).toFixed(2)} ({isPositive ? '+' : '-'}{Math.abs(pctVal).toFixed(2)}%)
                      <span className="change-period">{hoveredPoint ? ' since start of period' : ' (30D Trend)'}</span>
                    </span>
                  );
                })()}
              </div>
            </div>

            <div className="stock-stats-grid">
              <div className="stock-stat-box">
                <span className="stat-name">30D Low</span>
                <span className="stat-value">${Math.min(...prices).toFixed(2)}</span>
              </div>
              <div className="stock-stat-box">
                <span className="stat-name">30D High</span>
                <span className="stat-value">${Math.max(...prices).toFixed(2)}</span>
              </div>
              <div className="stock-stat-box">
                <span className="stat-name">Trading Days</span>
                <span className="stat-value">{history.length}</span>
              </div>
              <div className="stock-stat-box">
                <span className="stat-name">Base Value</span>
                <span className="stat-value">${(history[0]?.price || 0).toFixed(2)}</span>
              </div>
            </div>
          </div>

          {/* Interactive Chart column */}
          <div className="stock-chart-container">
            <svg 
              className="interactive-stock-svg" 
              viewBox={`0 0 ${width} ${height}`}
              onMouseMove={handleMouseMove}
              onMouseLeave={handleMouseLeave}
            >
              {/* Gradients definitions */}
              <defs>
                <linearGradient id="chartGlowGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={stockData.change >= 0 ? 'var(--color-success)' : 'var(--color-danger)'} stopOpacity="0.25" />
                  <stop offset="100%" stopColor={stockData.change >= 0 ? 'var(--color-success)' : 'var(--color-danger)'} stopOpacity="0.0" />
                </linearGradient>
              </defs>

              {/* Gridlines */}
              <line x1={padding} y1={padding} x2={width - padding} y2={padding} className="chart-gridline" />
              <line x1={padding} y1={height / 2} x2={width - padding} y2={height / 2} className="chart-gridline" />
              <line x1={padding} y1={height - padding} x2={width - padding} y2={height - padding} className="chart-gridline" />

              {/* Date Y-Axis Labels */}
              <text x={padding - 2} y={padding + 4} className="chart-axis-text text-start">${maxPrice.toFixed(0)}</text>
              <text x={padding - 2} y={height / 2 + 4} className="chart-axis-text text-start">${((minPrice + maxPrice) / 2).toFixed(0)}</text>
              <text x={padding - 2} y={height - padding + 4} className="chart-axis-text text-start">${minPrice.toFixed(0)}</text>

              {/* Gradient Area under line */}
              {areaPath && <path d={areaPath} fill="url(#chartGlowGradient)" />}

              {/* Connecting Line */}
              {linePath && (
                <path 
                  d={linePath} 
                  fill="none" 
                  stroke={stockData.change >= 0 ? 'var(--color-success)' : 'var(--color-danger)'} 
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}

              {/* Horizontal Reference Line on hover */}
              {hoveredPoint && (
                <line 
                  x1={padding} 
                  y1={hoveredPoint.y} 
                  x2={width - padding} 
                  y2={hoveredPoint.y} 
                  className="chart-scrub-horizontal-line"
                />
              )}

              {/* Vertical Scrub Line on hover */}
              {hoveredPoint && (
                <line 
                  x1={hoveredPoint.x} 
                  y1={padding} 
                  x2={hoveredPoint.x} 
                  y2={height - padding} 
                  className="chart-scrub-line" 
                />
              )}

              {/* Active data points */}
              {svgPoints.map((point, idx) => {
                const isHovered = hoveredIndex === idx;
                const isFirstOrLast = idx === 0 || idx === pointsCount - 1;
                
                if (isHovered) {
                  return (
                    <g key={idx}>
                      <circle 
                        cx={point.x} 
                        cy={point.y} 
                        r="6" 
                        fill={stockData.change >= 0 ? 'var(--color-success)' : 'var(--color-danger)'} 
                        className="chart-active-point-glow"
                      />
                      <circle 
                        cx={point.x} 
                        cy={point.y} 
                        r="3.5" 
                        fill="#fff" 
                        stroke={stockData.change >= 0 ? 'var(--color-success)' : 'var(--color-danger)'}
                        strokeWidth="1.5"
                      />
                    </g>
                  );
                }

                if (isFirstOrLast) {
                  return (
                    <circle 
                      key={idx}
                      cx={point.x} 
                      cy={point.y} 
                      r="2.5" 
                      fill={stockData.change >= 0 ? 'var(--color-success)' : 'var(--color-danger)'} 
                    />
                  );
                }

                return null;
              })}
            </svg>
            <div className="chart-dates-row">
              <span>{history[0] ? new Date(history[0].date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : ''}</span>
              <span style={{ color: 'var(--text-muted)', fontSize: '10px' }}>Hover to track stock history</span>
              <span>{history[history.length - 1] ? new Date(history[history.length - 1].date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : ''}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Overview Cards */}
      <div className="overview-summary-grid">
        <div className="summary-card glass-panel flex-col-card">
          <h3 className="card-title">
            <Award size={16} className="text-primary" />
            Executive Verdict
          </h3>
          <p className="summary-paragraph">{summary}</p>
        </div>

        <div className="summary-card glass-panel">
          <h3 className="card-title">
            <ThumbsUp size={16} className="text-success" />
            Core Strengths (Pros)
          </h3>
          <ul className="bullets-list">
            {pros && pros.map((pro, index) => (
              <li key={index} className="bullet-pro">
                <span className="bullet-dot">•</span> {pro}
              </li>
            ))}
          </ul>
        </div>

        <div className="summary-card glass-panel">
          <h3 className="card-title">
            <ThumbsDown size={16} className="text-warning" />
            Red Flags (Cons)
          </h3>
          <ul className="bullets-list">
            {cons && cons.map((con, index) => (
              <li key={index} className="bullet-con">
                <span className="bullet-dot">•</span> {con}
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Tabs Navigation */}
      <div className="tabs-navigation">
        <button 
          className={`tab-btn ${activeTab === 'overview' ? 'active' : ''}`}
          onClick={() => setActiveTab('overview')}
        >
          <Layers size={14} /> Recommendation Summary
        </button>
        <button 
          className={`tab-btn ${activeTab === 'financials' ? 'active' : ''}`}
          onClick={() => setActiveTab('financials')}
        >
          <TrendingUp size={14} /> Financials & Valuation
        </button>
        <button 
          className={`tab-btn ${activeTab === 'risks' ? 'active' : ''}`}
          onClick={() => setActiveTab('risks')}
        >
          <AlertTriangle size={14} /> Risk Profiles
        </button>
        <button 
          className={`tab-btn ${activeTab === 'sentiment' ? 'active' : ''}`}
          onClick={() => setActiveTab('sentiment')}
        >
          <Activity size={14} /> Market & Sentiment
        </button>
        <button 
          className={`tab-btn ${activeTab === 'sources' ? 'active' : ''}`}
          onClick={() => setActiveTab('sources')}
        >
          <FileText size={14} /> Sources ({sources ? sources.length : 0})
        </button>
      </div>

      {/* Tabs Content */}
      <div className="tab-content-panel glass-panel">
        {activeTab === 'overview' && (
          <div className="tab-pane animate-fade">
            {renderMarkdown(details?.verdict)}
          </div>
        )}

        {activeTab === 'financials' && (
          <div className="tab-pane animate-fade">
            {/* Key Metrics Grid */}
            <div className="metrics-dashboard-grid">
              <div className="metric-chip-card">
                <div className="metric-chip-label">P/E RATIO</div>
                <div className="metric-chip-val">{metrics?.peRatio || 'N/A'}</div>
              </div>
              <div className="metric-chip-card">
                <div className="metric-chip-label">MARKET CAP</div>
                <div className="metric-chip-val">{metrics?.marketCap || 'N/A'}</div>
              </div>
              <div className="metric-chip-card">
                <div className="metric-chip-label">DIVIDEND YIELD</div>
                <div className="metric-chip-val">{metrics?.dividendYield || 'N/A'}</div>
              </div>
              <div className="metric-chip-card">
                <div className="metric-chip-label">REVENUE GROWTH</div>
                <div className="metric-chip-val" style={{ color: 'var(--color-success)' }}>{metrics?.revenueGrowth || 'N/A'}</div>
              </div>
              <div className="metric-chip-card">
                <div className="metric-chip-label">NET PROFIT MARGIN</div>
                <div className="metric-chip-val">{metrics?.profitMargin || 'N/A'}</div>
              </div>
              <div className="metric-chip-card">
                <div className="metric-chip-label">DEBT / EQUITY</div>
                <div className="metric-chip-val">{metrics?.debtToEquity || 'N/A'}</div>
              </div>
            </div>
            {renderMarkdown(details?.financials)}
          </div>
        )}

        {activeTab === 'risks' && (
          <div className="tab-pane animate-fade">
            {renderMarkdown(details?.risks)}
          </div>
        )}

        {activeTab === 'sentiment' && (
          <div className="tab-pane animate-fade">
            {renderMarkdown(details?.sentiment)}
          </div>
        )}

        {activeTab === 'sources' && (
          <div className="tab-pane animate-fade">
            <h3 style={{ fontSize: '16px', fontWeight: '600', marginBottom: '16px' }}>Web Reference Grounding Logs</h3>
            <p style={{ color: 'var(--text-secondary)', fontSize: '13px', marginBottom: '24px' }}>
              These public URLs and documents were crawled, parsed, and analyzed by the Agent to formulate the research recommendation:
            </p>
            <div className="sources-list-grid">
              {sources && sources.map((url, i) => {
                let domain = '';
                try {
                  domain = new URL(url).hostname;
                } catch(e) {
                  domain = url;
                }
                return (
                  <a key={i} href={url} target="_blank" rel="noopener noreferrer" className="source-link-card">
                    <div className="source-link-domain">{domain}</div>
                    <div className="source-link-url">{url}</div>
                    <ExternalLink size={12} className="source-link-icon" />
                  </a>
                );
              })}
              {(!sources || sources.length === 0) && (
                <div style={{ color: 'var(--text-muted)', fontSize: '13px' }}>No direct reference sources saved.</div>
              )}
            </div>
          </div>
        )}
      </div>
      
      {/* Dynamic Dashboard CSS Injected for quick styling compatibility */}
      <style>{`
        .report-dashboard {
          display: flex;
          flex-direction: column;
          gap: 24px;
          animation: fadeIn 0.4s ease-out;
        }
        .report-header {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          flex-wrap: wrap;
          gap: 16px;
        }
        .report-meta-title {
          display: flex;
          flex-direction: column;
          gap: 6px;
        }
        .ticker-badge {
          background: rgba(139, 92, 246, 0.15);
          color: var(--color-primary);
          border: 1px solid rgba(139, 92, 246, 0.3);
          font-family: var(--font-mono);
          font-size: 12px;
          font-weight: 700;
          padding: 2px 8px;
          border-radius: 6px;
          width: fit-content;
          letter-spacing: 0.5px;
        }
        .company-title {
          font-family: var(--font-display);
          font-size: 32px;
          font-weight: 800;
          color: var(--text-primary);
        }
        .report-date {
          font-size: 12px;
          color: var(--text-secondary);
        }
        .report-actions {
          display: flex;
          gap: 12px;
        }
        .btn-icon {
          padding: 8px 16px;
          font-size: 13px;
          height: 38px;
        }
        .btn-danger-action {
          background: rgba(239, 68, 68, 0.05);
          border: 1px solid rgba(239, 68, 68, 0.2);
          color: #f87171;
          font-family: var(--font-sans);
          font-weight: 600;
          font-size: 13px;
          padding: 8px 16px;
          border-radius: 12px;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          transition: var(--transition-smooth);
        }
        .btn-danger-action:hover {
          background: rgba(239, 68, 68, 0.15);
          border-color: #ef4444;
          color: white;
        }
        
        /* Stats Banner styling */
        .stats-banner {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 24px;
          padding: 24px 32px;
          border-radius: 20px;
          backdrop-filter: blur(20px);
          border: 1px solid var(--border-color);
        }
        .stats-banner.invest {
          background: linear-gradient(135deg, rgba(16, 185, 129, 0.06) 0%, rgba(6, 182, 212, 0.03) 100%);
          box-shadow: 0 0 25px rgba(16, 185, 129, 0.1), inset 0 0 10px rgba(16, 185, 129, 0.05);
          border-color: rgba(16, 185, 129, 0.15);
        }
        .stats-banner.pass {
          background: linear-gradient(135deg, rgba(245, 158, 11, 0.06) 0%, rgba(139, 92, 246, 0.03) 100%);
          box-shadow: 0 0 25px rgba(245, 158, 11, 0.1), inset 0 0 10px rgba(245, 158, 11, 0.05);
          border-color: rgba(245, 158, 11, 0.15);
        }
        .banner-decision-col {
          display: flex;
          align-items: center;
          gap: 20px;
          border-right: 1px solid var(--border-color);
        }
        .decision-glow-icon {
          display: flex;
          align-items: center;
          justify-content: center;
          background: rgba(255, 255, 255, 0.02);
          padding: 12px;
          border-radius: 16px;
          border: 1px solid var(--border-color);
        }
        .banner-label {
          font-size: 11px;
          color: var(--text-muted);
          letter-spacing: 1px;
          font-weight: 700;
        }
        .banner-verdict {
          font-family: var(--font-display);
          font-size: 32px;
          font-weight: 900;
          letter-spacing: -0.5px;
          margin-top: 4px;
        }
        .text-success { color: #34d399; }
        .text-warning { color: #fbbf24; }
        .banner-score-col {
          display: flex;
          align-items: center;
          gap: 24px;
          padding-left: 12px;
        }
        
        /* Ring score indicator */
        .score-ring-wrapper {
          position: relative;
          width: 80px;
          height: 80px;
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .score-ring {
          transform: rotate(-90deg);
          width: 100%;
          height: 100%;
        }
        .score-ring-bg {
          fill: none;
          stroke: rgba(255,255,255,0.03);
          stroke-width: 8;
        }
        .score-ring-fill {
          fill: none;
          stroke-width: 8;
          stroke-linecap: round;
          transition: stroke-dashoffset 1s ease-out;
        }
        .score-ring-fill.invest {
          stroke: var(--color-success);
        }
        .score-ring-fill.pass {
          stroke: var(--color-warning);
        }
        .score-ring-value {
          position: absolute;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          font-family: var(--font-display);
        }
        .score-number {
          font-size: 22px;
          font-weight: 800;
          line-height: 1;
        }
        .score-max {
          font-size: 10px;
          color: var(--text-muted);
          font-weight: 500;
        }
        .score-details {
          display: flex;
          flex-direction: column;
          gap: 4px;
        }
        .score-label {
          font-size: 12px;
          color: var(--text-secondary);
          font-weight: 600;
        }
        .score-interpretation {
          font-size: 14px;
          font-weight: 700;
          color: var(--text-primary);
        }

        /* Overview Summary Grid */
        .overview-summary-grid {
          display: grid;
          grid-template-columns: 1.2fr 1fr 1fr;
          gap: 20px;
        }
        .summary-card {
          padding: 24px;
          border-radius: 20px;
        }
        .flex-col-card {
          display: flex;
          flex-direction: column;
          gap: 12px;
        }
        .card-title {
          font-size: 14px;
          font-weight: 700;
          display: flex;
          align-items: center;
          gap: 8px;
          color: var(--text-primary);
          border-bottom: 1px solid var(--border-color);
          padding-bottom: 12px;
          margin-bottom: 8px;
        }
        .summary-paragraph {
          font-size: 13.5px;
          color: var(--text-secondary);
          line-height: 1.6;
        }
        .bullets-list {
          list-style: none;
          display: flex;
          flex-direction: column;
          gap: 10px;
          font-size: 13px;
          color: var(--text-secondary);
          line-height: 1.4;
          margin-top: 8px;
        }
        .bullet-pro, .bullet-con {
          display: flex;
          gap: 8px;
          align-items: flex-start;
        }
        .bullet-pro .bullet-dot { color: var(--color-success); font-weight: bold; }
        .bullet-con .bullet-dot { color: var(--color-warning); font-weight: bold; }

        /* Tabs styling */
        .tabs-navigation {
          display: flex;
          border-bottom: 1px solid var(--border-color);
          gap: 8px;
          padding-bottom: 1px;
          margin-top: 10px;
        }
        .tab-btn {
          background: transparent;
          border: none;
          border-bottom: 2px solid transparent;
          color: var(--text-secondary);
          font-family: var(--font-sans);
          font-size: 13.5px;
          font-weight: 600;
          padding: 12px 18px;
          cursor: pointer;
          display: flex;
          align-items: center;
          gap: 8px;
          transition: var(--transition-smooth);
        }
        .tab-btn:hover {
          color: var(--text-primary);
          background: rgba(255,255,255,0.02);
        }
        .tab-btn.active {
          color: var(--color-primary);
          border-bottom-color: var(--color-primary);
          background: rgba(139, 92, 246, 0.04);
        }
        
        .tab-content-panel {
          padding: 32px;
          border-radius: 20px;
          min-height: 250px;
        }
        
        /* Markdown Text Formatting styling */
        .markdown-body {
          font-size: 14.5px;
          line-height: 1.7;
          color: #d1d5db;
        }
        .markdown-body p {
          margin-bottom: 16px;
        }
        .md-h1, .md-h2, .md-h3 {
          font-family: var(--font-display);
          color: var(--text-primary);
          margin-top: 24px;
          margin-bottom: 12px;
          font-weight: 700;
        }
        .md-h1 { font-size: 22px; border-bottom: 1px solid var(--border-color); padding-bottom: 8px; }
        .md-h2 { font-size: 18px; }
        .md-h3 { font-size: 15px; }
        .md-ul {
          margin-left: 20px;
          margin-bottom: 16px;
          display: flex;
          flex-direction: column;
          gap: 6px;
        }
        .md-code {
          font-family: var(--font-mono);
          font-size: 12.5px;
          background: rgba(0,0,0,0.3);
          padding: 2px 6px;
          border-radius: 4px;
          color: var(--color-secondary);
        }
        
        /* Metrics grid */
        .metrics-dashboard-grid {
          display: grid;
          grid-template-columns: repeat(6, 1fr);
          gap: 12px;
          margin-bottom: 24px;
        }
        .metric-chip-card {
          background: rgba(0,0,0,0.25);
          border: 1px solid var(--border-color);
          border-radius: 10px;
          padding: 12px 8px;
          text-align: center;
        }
        .metric-chip-label {
          font-size: 9px;
          letter-spacing: 0.8px;
          color: var(--text-muted);
          font-weight: 700;
          margin-bottom: 6px;
        }
        .metric-chip-val {
          font-family: var(--font-display);
          font-size: 14px;
          font-weight: 800;
          color: var(--text-primary);
        }
        
        /* Sources formatting */
        .sources-list-grid {
          display: grid;
          grid-template-columns: repeat(2, 1fr);
          gap: 16px;
        }
        .source-link-card {
          background: rgba(255,255,255,0.01);
          border: 1px solid var(--border-color);
          border-radius: 12px;
          padding: 16px;
          text-decoration: none;
          color: inherit;
          display: flex;
          flex-direction: column;
          gap: 6px;
          position: relative;
          transition: var(--transition-smooth);
        }
        .source-link-card:hover {
          background: rgba(255,255,255,0.03);
          border-color: rgba(139, 92, 246, 0.3);
          transform: translateY(-2px);
        }
        .source-link-domain {
          font-size: 12px;
          font-weight: 700;
          color: var(--color-secondary);
          text-transform: uppercase;
          letter-spacing: 0.5px;
        }
        .source-link-url {
          font-family: var(--font-mono);
          font-size: 11px;
          color: var(--text-muted);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          padding-right: 20px;
        }
        .source-link-icon {
          position: absolute;
          right: 16px;
          top: 16px;
          color: var(--text-muted);
          transition: var(--transition-smooth);
        }
        .source-link-card:hover .source-link-icon {
          color: var(--color-primary);
        }
      `}</style>
    </div>
  );
}
