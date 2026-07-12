import axios from 'axios';
import * as cheerio from 'cheerio';
import { ChatGoogleGenerativeAI } from '@langchain/google-genai';
import { ChatOpenAI } from '@langchain/openai';
import { SystemMessage, HumanMessage } from '@langchain/core/messages';

// User-Agent for search fallback
const USER_AGENTS = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Safari/605.1.15',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:109.0) Gecko/20100101 Firefox/119.0'
];

// Helper to choose a random User Agent
const getRandomUserAgent = () => USER_AGENTS[Math.floor(Math.random() * USER_AGENTS.length)];

// DuckDuckGo Scraper fallback
async function searchDuckDuckGo(query) {
  try {
    const url = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`;
    const response = await axios.get(url, {
      headers: {
        'User-Agent': getRandomUserAgent(),
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.5',
      },
      timeout: 3500
    });

    const $ = cheerio.load(response.data);
    const results = [];
    
    $('.result__body').each((i, elem) => {
      if (i >= 5) return; // limit to 5 results
      const titleElem = $(elem).find('.result__a');
      const snippetElem = $(elem).find('.result__snippet');
      
      const title = titleElem.text().trim();
      const link = titleElem.attr('href');
      const snippet = snippetElem.text().trim();
      
      if (title && link) {
        // Decode DDG link redirection if needed
        let finalLink = link;
        if (link.includes('//duckduckgo.com/y.js?')) {
          const urlParams = new URLSearchParams(link.split('?')[1]);
          finalLink = urlParams.get('uddg') || link;
        }
        
        results.push({
          title,
          url: finalLink,
          snippet
        });
      }
    });
    
    return results;
  } catch (error) {
    console.error('DuckDuckGo Scrape error:', error.message);
    return [];
  }
}

// Tavily search
async function searchTavily(query, apiKey) {
  try {
    const response = await axios.post('https://api.tavily.com/search', {
      api_key: apiKey,
      query: query,
      search_depth: 'basic',
      max_results: 5
    }, { timeout: 3000 });
    
    return response.data.results.map(r => ({
      title: r.title,
      url: r.url,
      snippet: r.content
    }));
  } catch (error) {
    console.error('Tavily search error:', error.message);
    return null; // fallback to next
  }
}

// Serper.dev search
async function searchSerper(query, apiKey) {
  try {
    const response = await axios.post('https://google.serper.dev/search', {
      q: query,
      num: 5
    }, {
      headers: {
        'X-API-KEY': apiKey,
        'Content-Type': 'application/json'
      },
      timeout: 3000
    });
    
    return response.data.organic.map(r => ({
      title: r.title,
      url: r.link,
      snippet: r.snippet
    }));
  } catch (error) {
    console.error('Serper search error:', error.message);
    return null; // fallback to next
  }
}

// Master search selector
async function performSearch(query, settings) {
  const isPlaceholderKey = (key) => {
    if (!key) return true;
    const k = key.trim().toLowerCase();
    return k === '' || k.includes('your_') || k.includes('placeholder') || k.includes('api_key_here');
  };

  // Try Tavily
  if (settings.tavilyApiKey && !isPlaceholderKey(settings.tavilyApiKey)) {
    const res = await searchTavily(query, settings.tavilyApiKey);
    if (res && res.length > 0) return res;
  }
  
  // Try Serper
  if (settings.serperApiKey && !isPlaceholderKey(settings.serperApiKey)) {
    const res = await searchSerper(query, settings.serperApiKey);
    if (res && res.length > 0) return res;
  }
  
  // Fallback to DuckDuckGo Scrape
  console.log(`Performing fallback DuckDuckGo scrape for query: "${query}"`);
  return await searchDuckDuckGo(query);
}

// Helper to extract JSON from markdown wrapped text
function cleanJsonResponse(text) {
  try {
    // If it's already a clean JSON
    return JSON.parse(text);
  } catch (e) {
    // Attempt to extract JSON from markdown codeblock
    const jsonMatch = text.match(/```json\s*([\s\S]*?)\s*```/) || text.match(/```\s*([\s\S]*?)\s*```/);
    if (jsonMatch && jsonMatch[1]) {
      try {
        return JSON.parse(jsonMatch[1].trim());
      } catch (innerError) {
        console.error('Failed to parse extracted JSON block:', innerError);
      }
    }
    
    // Find the first '{' and last '}'
    const firstBrace = text.indexOf('{');
    const lastBrace = text.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace !== -1) {
      try {
        return JSON.parse(text.substring(firstBrace, lastBrace + 1));
      } catch (innerError) {
        console.error('Failed to parse substring between braces:', innerError);
      }
    }
    
    throw new Error('LLM output could not be parsed as JSON: ' + text.substring(0, 200) + '...');
  }
}

function generateMockStockData(ticker, companyName) {
  // Use a simple seed based on ticker to keep the stock chart consistent for a given ticker
  let seed = 0;
  const str = (ticker || 'COMP') + (companyName || '');
  for (let i = 0; i < str.length; i++) {
    seed = (seed + str.charCodeAt(i) * 31) % 10000;
  }
  
  // Seeded random number generator
  const random = () => {
    const x = Math.sin(seed++) * 10000;
    return x - Math.floor(x);
  };

  const basePrice = 50 + random() * 450; // Between $50 and $500
  const history = [];
  const days = 22; // approx 30 calendar days of trading
  let currentPrice = basePrice;

  const now = new Date();
  for (let i = days - 1; i >= 0; i--) {
    const date = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
    // Skip weekends for realistic stock history
    if (date.getDay() === 0 || date.getDay() === 6) {
      continue;
    }
    
    // Random walk
    const changePct = (random() - 0.47) * 4; // slight upward bias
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
}

async function fetchStockData(ticker, companyName) {
  if (!ticker || ticker === 'N/A') {
    return generateMockStockData(ticker, companyName);
  }

  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${ticker}?range=1mo&interval=1d`;
    const response = await axios.get(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0'
      },
      timeout: 2500
    });

    const chart = response.data.chart.result[0];
    const prices = chart.indicators.quote[0].close;
    const timestamps = chart.timestamp;
    
    if (!prices || prices.length === 0) {
      throw new Error('No prices found');
    }

    const currentPrice = chart.meta.regularMarketPrice || prices[prices.length - 1];
    const prevClose = chart.meta.previousClose || prices[0];
    const change = currentPrice - prevClose;
    const changePercent = (change / prevClose) * 100;
    
    const history = [];
    for (let i = 0; i < prices.length; i++) {
      if (prices[i] !== null && prices[i] !== undefined) {
        const date = new Date((timestamps[i] || (Date.now() / 1000)) * 1000).toISOString().split('T')[0];
        history.push({
          date,
          price: parseFloat(prices[i].toFixed(2))
        });
      }
    }

    return {
      ticker,
      currentPrice: parseFloat(currentPrice.toFixed(2)),
      change: parseFloat(change.toFixed(2)),
      changePercent: parseFloat(changePercent.toFixed(2)),
      currency: chart.meta.currency || 'USD',
      history
    };
  } catch (error) {
    console.warn(`WARNING: Failed to fetch stock data for ${ticker} (${error.message}). Generating high-fidelity fallback...`);
    return generateMockStockData(ticker, companyName);
  }
}

export async function runResearchAgent(companyName, settings, onProgress) {
  const isDemoMode = !settings.geminiApiKey && !settings.openAiApiKey;
  
  if (isDemoMode) {
    return await runDemoMode(companyName, onProgress);
  }
  
  try {
    // Step 1: Initialize
    onProgress({ status: 'START_RESEARCH', message: `Initializing intelligence gathering for "${companyName}"...` });
    await new Promise(r => setTimeout(r, 300));

    // Step 2: Run all search queries in parallel
    onProgress({ 
      status: 'SEARCHING_DATA', 
      message: 'Searching financials, competitor analysis, and business risks in parallel...' 
    });

    const financialQuery = `${companyName} stock financial metrics P/E ratio revenue growth margin balance sheet`;
    const marketQuery = `${companyName} competitor analysis market share news sentiment product quality`;
    const riskQuery = `${companyName} business risks legal issues debt liability headwinds regulatory threat`;

    // Execute concurrent queries
    const [financialResults, marketResults, riskResults] = await Promise.all([
      performSearch(financialQuery, settings),
      performSearch(marketQuery, settings),
      performSearch(riskQuery, settings)
    ]);

    // Combine all sources
    const allResults = [
      ...(financialResults || []),
      ...(marketResults || []),
      ...(riskResults || [])
    ];
    const uniqueSources = Array.from(new Set(allResults.map(r => r.url)));
    const sourcesSummary = allResults.map(r => `Source: ${r.title}\nLink: ${r.url}\nExcerpt: ${r.snippet}\n`).join('\n---\n');

    onProgress({ status: 'ANALYZING_DATA', message: `Synthesizing context from ${uniqueSources.length} global data sources...` });
    await new Promise(r => setTimeout(r, 400));

    // Step 5: AI Reasoning Model Choice
    onProgress({ status: 'RUNNING_DECISION_ENGINE', message: 'Calculating risk weights and running qualitative decision engine...' });
    
    let model;
    if (settings.openAiApiKey) {
      model = new ChatOpenAI({
        openAIApiKey: settings.openAiApiKey,
        modelName: 'gpt-4o-mini',
        temperature: 0.2
      });
    } else {
      model = new ChatGoogleGenerativeAI({
        apiKey: settings.geminiApiKey,
        modelName: 'gemini-3.5-flash',
        temperature: 0.2
      });
    }

    const systemPrompt = `You are a Senior Investment Research Agent at a elite venture capital and hedge fund.
Your task is to analyze a target company, review web search data, and make an objective decision: INVEST (BUY) or PASS (HOLD/SELL).
Be extremely analytical, strict, and rigorous. Do not give generic praise. Focus on financial metrics, risk factors, competitive moats, and sentiment.

You MUST respond strictly with a valid JSON object. Do not output any markdown block wrappers (like \`\`\`json) outside the JSON, unless needed, but returning raw JSON is preferred.
The JSON must follow this exact format:
{
  "ticker": "TICKER_SYMBOL",
  "score": 0-100 (integer representing investment strength, where 80+ indicates INVEST, below 80 is PASS),
  "decision": "INVEST" or "PASS",
  "summary": "A concise 3-4 sentence paragraph summarizing your final verdict.",
  "pros": [
    "Key pro 1 with specific details",
    "Key pro 2 with specific details",
    "Key pro 3 with specific details"
  ],
  "cons": [
    "Key con 1 with specific details",
    "Key con 2 with specific details",
    "Key con 3 with specific details"
  ],
  "metrics": {
    "peRatio": "P/E ratio or N/A",
    "marketCap": "Market capitalization or N/A",
    "dividendYield": "Dividend yield or N/A",
    "revenueGrowth": "Recent revenue growth or N/A",
    "profitMargin": "Net profit margin or N/A",
    "debtToEquity": "Debt-to-equity ratio or N/A"
  },
  "details": {
    "verdict": "A concise, high-impact markdown summary explaining why you decided to INVEST or PASS, and what specific milestones should be watched (under 150 words).",
    "financials": "A bulleted markdown summary of key financials, growth, margins, and debt/cash conversion status (under 150 words).",
    "risks": "A bulleted markdown summary of critical operational, regulatory, and technological risks (under 150 words).",
    "sentiment": "A bulleted markdown summary of public/analyst opinion, competitor dynamics, and brand strength (under 150 words)."
  }
}`;

    const humanPrompt = `Evaluate the following company: **${companyName}**

Here is the real-time web research findings we gathered:
=== RESEARCH START ===
${sourcesSummary}
=== RESEARCH END ===

Analyze this research material and generate the complete JSON report. Keep all markdown fields in the "details" object analytical, crisp, and dense with insights, using bullet points where possible. Avoid any boilerplate introductions, conclusions, or generic filler sentences to minimize response time. Limit each field under "details" strictly to under 150 words. Do not use placeholders. If exact numbers are not in the text, estimate intelligently based on industry norms and state so, or list as N/A.`;

    onProgress({ status: 'GENERATING_REPORT', message: 'Authoring deep-dive research dossier & compiling verdict...' });

    const response = await model.invoke([
      new SystemMessage(systemPrompt),
      new HumanMessage(humanPrompt)
    ]);

    const resultText = response.content;
    const reportData = cleanJsonResponse(resultText);

    // Ensure all required fields in details exist to prevent DB validation errors
    if (!reportData.details) reportData.details = {};
    const requiredKeys = ['verdict', 'financials', 'risks', 'sentiment'];
    for (const key of requiredKeys) {
      if (!reportData.details[key] || typeof reportData.details[key] !== 'string' || reportData.details[key].trim() === '') {
        reportData.details[key] = 'No detailed analysis generated for this section.';
      }
    }

    // Add unique sources to report
    reportData.sources = uniqueSources.slice(0, 10);
    reportData.companyName = companyName;

    try {
      onProgress({ status: 'FETCHING_STOCK_DATA', message: `Retrieving real-time stock details for ${reportData.ticker || 'company'}...` });
      reportData.stockData = await fetchStockData(reportData.ticker, companyName);
    } catch (e) {
      console.warn("Failed fetching stock data:", e);
    }

    onProgress({ status: 'COMPLETE', message: 'Research complete! Rendering dashboard...', data: reportData });
    return reportData;

  } catch (error) {
    console.error('Agent Execution Error:', error);
    onProgress({ 
      status: 'FALLBACK_DEMO', 
      message: `⚠️ API Key Error (${error.message.substring(0, 60)}...). Falling back to simulated Demo Mode...` 
    });
    await new Promise(r => setTimeout(r, 1500));
    return await runDemoMode(companyName, onProgress);
  }
}

// Simulated high-fidelity agent runs for Demo Mode (so users can test immediately)
async function runDemoMode(companyName, onProgress) {
  onProgress({ status: 'START_RESEARCH', message: `[DEMO MODE] Initializing intelligence gathering for "${companyName}"...` });
  await new Promise(r => setTimeout(r, 400));

  onProgress({ status: 'SEARCHING_FINANCIALS', message: '[DEMO MODE] Querying SEC filings, earnings revisions, and P/E multiples...' });
  await new Promise(r => setTimeout(r, 400));

  onProgress({ status: 'SEARCHING_MARKET', message: '[DEMO MODE] Scraping consumer sentiment index, market share indices, and competitors...' });
  await new Promise(r => setTimeout(r, 400));

  onProgress({ status: 'SEARCHING_RISKS', message: '[DEMO MODE] Auditing liabilities, debt covenants, and anti-trust litigation logs...' });
  await new Promise(r => setTimeout(r, 400));

  onProgress({ status: 'ANALYZING_DATA', message: '[DEMO MODE] Aggregating data vectors and computing historical correlations...' });
  await new Promise(r => setTimeout(r, 400));

  onProgress({ status: 'RUNNING_DECISION_ENGINE', message: '[DEMO MODE] Running Monte Carlo simulations and scoring risk-adjusted returns...' });
  await new Promise(r => setTimeout(r, 400));

  onProgress({ status: 'GENERATING_REPORT', message: '[DEMO MODE] Compiling final qualitative metrics and rating thresholds...' });
  await new Promise(r => setTimeout(r, 400));

  // Determine a realistic score/decision based on company name
  const nameLower = companyName.toLowerCase();
  let score = 75;
  let decision = 'PASS';
  let ticker = companyName.substring(0, 4).toUpperCase();
  let summary = '';
  let pros = [];
  let cons = [];
  let metrics = {};
  let details = {};

  if (nameLower.includes('nvidia') || nameLower.includes('nvda')) {
    ticker = 'NVDA';
    score = 88;
    decision = 'INVEST';
    summary = 'Nvidia maintains an insurmountable competitive moat in high-performance AI silicon, graphics processing units, and CUDA software ecosystem. Despite high valuation multiples (P/E over 60) and concerns of a cyclical chip slowdown, their hyperscaler demand remains robust and margins are exceptionally high at 75%.';
    pros = [
      'Absolute dominance in the AI accelerator market with over 90% share of enterprise AI deployments.',
      'Software lock-in via CUDA platform makes developer migration to AMD/Intel highly difficult.',
      'Exceptional pricing power yielding gross margins above 75% and net profit margins above 50%.'
    ];
    cons = [
      'Stretched valuation multiples, discounting multiple years of triple-digit growth.',
      'Potential headwinds from trade restrictions in China, which historically represented a key region.',
      'Customer concentration risk as top hyperscalers build proprietary custom silicon (TPUs, Trainium).'
    ];
    metrics = {
      peRatio: '68.4',
      marketCap: '$3.22T',
      dividendYield: '0.02%',
      revenueGrowth: '262% YoY',
      profitMargin: '53.4%',
      debtToEquity: '0.17'
    };
    details = {
      verdict: '### Executive Summary\n\nNvidia stands at the absolute center of the generative AI revolution. We assign a strong **INVEST (BUY)** recommendation. The valuation is demanding, but their market dominance and compounding software advantages make it a core growth asset.\n\n#### Key Milestones to Watch\n* Hyperscaler capex projections for the next 4 quarters.\n* Blackwell architecture production ramp-up speed and supply-chain yields.\n* Custom ASIC developments from Google, Amazon, and Microsoft.',
      financials: '### Financial Analysis\n\n* **Revenue Acceleration**: Net sales skyrocketed by 262% year-over-year, driven primarily by the Data Center segment ($22.6B out of $26B total revenue).\n* **Profitability margins**: Record gross margin of 78.4% and net margin of 53.4% represent class-leading performance in the hardware space.\n* **Balance Sheet Quality**: Debt of $8.5B is minuscule compared to a cash pile of $31.4B, yielding a debt-to-equity ratio of 0.17, indicating absolute financial health.',
      risks: '### Risk Assessment\n\n1. **Geopolitical Risk**: Escalating US-China technology blockades could hinder NVDA\'s capacity to ship modified chips (H20) to China, impacting ~10-15% of data center revenues.\n2. **Valuation Reversal**: Operating under a highly priced multiple, any earnings miss or cooling off in AI server builds could trigger a sharp 20-30% valuation contraction.\n3. **Supply Chain Bottlenecks**: Nvidia is heavily dependent on TSMC for advanced packaging (CoWoS). Any geographical crisis in Taiwan poses a systemic threat.',
      sentiment: '### Market Sentiment & Competitors\n\n* **Sentiment Analysis**: Sentiment is overwhelmingly positive in retail and institutional segments, with analysts continuously revising price targets upward.\n* **Competitive Landscape**: While AMD (MI300 series) and Intel (Gaudi 3) offer cheaper alternatives, they lack the optimized CUDA library support. NVDA maintains a multi-year software advantage.'
    };
  } else if (nameLower.includes('tesla') || nameLower.includes('tsla')) {
    ticker = 'TSLA';
    score = 72;
    decision = 'PASS';
    summary = 'Tesla is navigating a transitional phase marked by compressing automotive margins, slowing global EV demand, and intensifying price wars from domestic Chinese competitors (BYD). While its FSD (Full Self-Driving) and robotics projects hold massive long-term option value, the core business faces substantial near-term pressure.';
    pros = [
      'Unrivaled global EV brand recognition and highly efficient vertical integration.',
      'Significant cash reserves ($26.8B) allowing it to fund future projects (Robotaxi, Optimus) internally.',
      'Energy storage business (Megapack) is growing rapidly at over 100% year-over-year.'
    ];
    cons = [
      'Automotive gross margin (ex-credits) has degraded from 28% to below 15% due to price cuts.',
      'Intensifying competition from highly verticalized Chinese players (BYD, Xiaomi) in global markets.',
      'Heavy reliance on regulatory EV credits to artificially boost GAAP net income.'
    ];
    metrics = {
      peRatio: '58.2',
      marketCap: '$720B',
      dividendYield: 'N/A',
      revenueGrowth: '-2.0% YoY',
      profitMargin: '12.8%',
      debtToEquity: '0.08'
    };
    details = {
      verdict: '### Executive Summary\n\nWe recommend a **PASS (HOLD)**. Tesla is trading like an AI/Robotics company while generating 80% of its cash flow from a slowing, asset-heavy car manufacturing business. Until auto margins stabilize and autonomous driving (FSD v12+) generates material SaaS revenues, capital is better allocated elsewhere.\n\n#### Key Milestones to Watch\n* Next-gen low-cost vehicle platform (Model 2) release date and production milestones.\n* Gross margins excluding regulatory credit revenues.\n* FSD software take-rate updates in North America and China.',
      financials: '### Financial Analysis\n\n* **Topline Slowdown**: Automotive revenues declined by 9% YoY in the recent quarter. Overcapacity at Gigafactories has led to inventory build-ups.\n* **Margin Compression**: Operating margins fell from double digits to 5.5% as price cuts failed to stimulate proportional volume growth.\n* **Energy Division Bright Spot**: Tesla Energy generated $1.6B, showing high profitability, but remains too small to fully offset auto declines.',
      risks: '### Risk Assessment\n\n1. **Execution Risk on AI**: Tesla\'s multi-billion dollar valuation depends on FSD and Robotaxis. A delay in regulatory approvals or failure to achieve Level 4/5 autonomy would decimate the investment thesis.\n2. **Key-Man Risk**: CEO Elon Musk\'s split focus across SpaceX, xAI, Neuralink, and X introduces corporate governance concerns.\n3. **Cyclical EV Slowdown**: High interest rates make auto financing expensive, shifting consumer interest towards hybrids.',
      sentiment: '### Market Sentiment & Competitors\n\n* **Sentiment Analysis**: Sentiment is highly polarized. Bulls point to FSD licensing and Dojo supercomputer potential; bears focus on stagnant delivery numbers and high multiples.\n* **Competitive Landscape**: BYD has overtaken Tesla in volume. Competitors in China launch high-spec EVs at lower prices, eroding Tesla\'s market share.'
    };
  } else {
    // General Template for other companies
    ticker = ticker.substring(0, 4);
    score = 76; // Pass by default
    decision = 'PASS';
    summary = `A comprehensive review of ${companyName} suggests a cautious investment outlook. While the company exhibits stable balance sheet health and consistent industry standing, its growth catalyst is currently fully priced in, and macroeconomic headwinds limit upside potential.`;
    pros = [
      'Established market footprint with sticky customer segments and strong brand presence.',
      'Reasonable liquid reserves with a well-managed leverage ratio compared to peers.',
      'Stable operational metrics with consistent return on equity.'
    ];
    cons = [
      'Low revenue growth rate failing to keep pace with high-growth technology sectors.',
      'Rising input costs and wages squeezing operating profit margins.',
      'Lack of clear disruptive AI integration or long-term growth catalyst.'
    ];
    metrics = {
      peRatio: '24.1',
      marketCap: '$85B',
      dividendYield: '2.1%',
      revenueGrowth: '4.5% YoY',
      profitMargin: '10.2%',
      debtToEquity: '0.45'
    };
    details = {
      verdict: `### Executive Summary\n\nWe recommend a **PASS** on ${companyName}. The risk-to-reward ratio is balanced, offering little alpha relative to index trackers. We suggest waiting for a more attractive valuation entry point or a clearer strategic pivot toward secular growth areas.\n\n#### Key Milestones to Watch\n* Quarter-over-quarter operating margin improvements.\n* Strategic partnership announcements or expansion into international markets.\n* Capital allocation changes, such as share buybacks or increased dividends.`,
      financials: `### Financial Analysis\n\n* **Revenue Analysis**: Growth has flattened to 4.5% YoY, representing mature cycle operations.\n* **Capital Structure**: Debt-to-equity is comfortable at 0.45, with no major debt maturities coming due in the next 18 months.\n* **Cash Conversion**: Free cash flow conversion remains healthy at 85% of operating income, supporting dividend safety.`,
      risks: `### Risk Assessment\n\n1. **Macro Headwinds**: Inflationary pressures and interest rate volatility could suppress business capital expenditure in the near term.\n2. **Technological Obsolescence**: Lagging behind in digital transformation could result in market share loss to more agile tech-native competitors.\n3. **Regulatory Changes**: Strict compliance standards could drive up compliance costs by 5-10%.`,
      sentiment: `### Market Sentiment & Competitors\n\n* **Sentiment Analysis**: Neutral. Analyst consensus sits mostly at "Hold" with price targets closely matching current trading price.\n* **Competitive Landscape**: Peer companies are aggressively cutting costs and investing in AI tools, creating a highly competitive market environment.`
    };
  }

  const reportData = {
    companyName,
    ticker,
    score,
    decision,
    summary,
    pros,
    cons,
    metrics,
    details,
    sources: [
      'https://finance.yahoo.com',
      'https://www.sec.gov/edgar',
      'https://www.bloomberg.com',
      'https://www.investopedia.com'
    ],
    createdAt: new Date().toISOString()
  };

  onProgress({ status: 'FETCHING_STOCK_DATA', message: `[DEMO MODE] Retrieving stock details for ${ticker}...` });
  await new Promise(r => setTimeout(r, 800));
  reportData.stockData = await fetchStockData(ticker, companyName);

  onProgress({ status: 'COMPLETE', message: '[DEMO MODE] Research complete! Rendered dashboard...', data: reportData });
  return reportData;
}
