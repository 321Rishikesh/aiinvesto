# AIvesto: AI Investment Research Agent

AIvesto is an autonomous investment research application that performs deep qualitative and quantitative analysis on public companies in real-time. By orchestrating targeted web search tasks, crawling financial indicators, analyzing news sentiment, and evaluating corporate risks, the agent delivers a calculated **Investment Score (0-100)** and a definitive **INVEST or PASS** decision, backed by structured reasoning.

---

## Overview

AIvesto takes a company name or ticker symbol and triggers a step-by-step intelligence gathering process:
1. **Web Grounding & Crawling**: Queries search indexes to fetch recent earnings summaries, SEC filings, product performance reviews, and competitor movements.
2. **Financial Evaluation**: Examines key multiples including P/E ratios, market caps, net profit margins, revenue growth rates, and leverage constraints.
3. **Risk Analysis**: Scans litigation filings, anti-trust investigations, and regulatory changes to identify business threats.
4. **Hedge Fund Synthesis**: Processes gathered details through a Venture Capital/Hedge Fund reasoning chain to formulate a final report.

The interface is built with premium **dark-themed glassmorphism**, providing a dynamic progress monitor (real-time stream of the agent's thoughts), tabbed reports (Overview, Financials, Risks, Sentiment, Sources), and history logging with persistent storage.

---

## How to Run It

### 1. Prerequisites
- **Node.js** (v18.0.0 or higher) and **npm** (v9.0.0 or higher) must be installed.
- **MongoDB** (Optional): A local MongoDB server running on `mongodb://localhost:27017` or a MongoDB Atlas URI. 
  *(AIvesto features an automatic JSON-file fallback, so it runs out-of-the-box even without a MongoDB database setup).*

### 2. Quick Start Configuration
First, run the automatic installer script from the root folder:
```bash
npm run setup
```
This script installs all workspace, backend, and frontend dependencies.

### 3. Running the Application
Launch both services (Express API backend and Vite + React frontend) concurrently with:
```bash
npm run dev
```
- The frontend will open at: **http://localhost:5173**
- The backend API server will run at: **http://localhost:5000**

### 4. API Keys & LLM Setup
Once the web UI loads, click the **Settings icon** (⚙️) in the sidebar header to configure your keys:
- **Google Gemini API Key**: (Highly Recommended) Free/developer keys run `gemini-1.5-flash` natively.
- **OpenAI API Key**: (Optional) If provided, routes reasoning through `gpt-4o-mini`.
- **Tavily Search API Key**: (Optional) Enhances agent search results. If left blank, the backend falls back to an integrated free web scraper using Axios & Cheerio on DuckDuckGo HTML results.
- **Demo Mode**: If you save settings with no API keys, AIvesto operates in a high-fidelity **Demo Mode**, displaying mock steps and generating sample reports for companies like *Nvidia*, *Tesla*, or general templates, allowing immediate layout validation.

---

## How It Works

### Approach & Architecture
AIvesto implements a decoupled **Client-Server-Agent** architecture:

1. **Client (React + Vite)**: Sends a GET query to the backend and listens to updates using **Server-Sent Events (SSE)**. It displays live status cards, prints terminal-style execution logs, and animates a radial gauge once the final data model is loaded.
2. **Server (Express + Node.js)**: Manages database transactions, credentials storage, and coordinates SSE event flushes.
3. **Agent Core (LangChain.js)**: Runs inside the server:
   - Formulates three distinct search queries to gather discrete information packages (Financials, Sentiment, and Risks).
   - Triggers the Web Search tools sequentially (using Tavily, Serper, or the local scraping fallback).
   - Aggregates and strips search snippets to avoid token overhead.
   - Executes a structured reasoning prompt enforcing a strict JSON Schema return, forcing the LLM to write full markdown analysis blocks rather than simple summaries.

---

## Key Decisions & Trade-Offs

- **Server-Sent Events (SSE) vs. HTTP Polling**: We chose SSE over standard API polling because it allows a single long-lived HTTP connection where the agent can stream its progress logs (e.g. "Analyzing risk factors...") live. It provides a real-time, terminal-like feel.
- **Cheerio/Axios Scraper Fallback**: To ensure the project can be run out-of-the-box with zero configuration, we implemented a custom HTML parser for DuckDuckGo. While third-party APIs (Tavily/Serper) are faster and bypass rate limits, our free parser ensures the agent remains fully functional without user search subscriptions.
- **Polymorphic Database Helper**: If the Express server fails to connect to MongoDB, instead of crashing, it automatically boots up an in-memory/JSON-file database fallback (`backend/mock_db.json`). This ensures that search history and delete options work flawlessly even without database servers running.

---

## Example Runs

### Case 1: NVIDIA (NVDA)
- **Recommendation**: `INVEST / BUY`
- **Score**: 88/100
- **Summary**: Nvidia maintains an insurmountable competitive moat in high-performance AI silicon, graphics processing units, and the CUDA software ecosystem. Gross margins at 75% are best-in-class.
- **Pros**:
  - Dominance in the AI accelerator market with over 90% share.
  - Software lock-in via CUDA platform makes developer migration highly difficult.
  - Exceptional pricing power yielding profit margins above 50%.
- **Cons**:
  - Stretched valuation multiples discounting multiple years of triple-digit growth.
  - Potential headwinds from US-China export trade blocks.

### Case 2: Tesla (TSLA)
- **Recommendation**: `PASS / HOLD`
- **Score**: 72/100
- **Summary**: Tesla is navigating a transitional phase marked by compressing automotive margins, slowing global EV demand, and price wars from domestic Chinese competitors like BYD.
- **Pros**:
  - Unrivaled global EV brand recognition.
  - High liquid cash reserves ($26.8B).
- **Cons**:
  - Automotive gross margin (ex-credits) has degraded from 28% to below 15%.
  - High execution risk on autonomous driving (FSD) licensing.

---

## Future Improvements

If given more time, we would implement:
1. **Interactive Valuation Modeling**: A tab where users can modify growth rates, discount rates, and multiples, recalculating the DCF (Discounted Cash Flow) and AI rating instantly.
2. **LangGraph.js Cyclical Workflows**: Upgrade the LangChain pipeline to a LangGraph cyclical graph, where the LLM evaluates the quality of its search findings and self-corrects by triggering secondary search queries if data is sparse.
3. **PDF Exporting Engine**: Add an advanced layout formatter to compile the tabbed dashboards into print-ready PDF reports.
