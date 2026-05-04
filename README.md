# WAP-Agent

> A WhatsApp AI Evaluation Agent powered by Anthropic Claude and OpenAI — built to automate, evaluate, and benchmark AI-driven WhatsApp interactions at both individual and group levels.

---

## Overview

**WAP-Agent** is a Node.js/TypeScript project that integrates AI language models (Claude via Anthropic SDK and GPT via OpenAI SDK) with WhatsApp workflows. It is structured around a suite of evaluation scripts and configurable prompt modules, enabling developers to test, compare, and iterate on AI agent responses in real WhatsApp contexts — including individual chats and group conversations.

The project spans multiple evaluation milestones, suggesting it was developed iteratively to benchmark AI performance across different prompt strategies.

---

## Features

- **Multi-LLM Support** — Integrates both Anthropic Claude (`@anthropic-ai/sdk`) and OpenAI (`openai`) for flexible model comparisons.
- **WhatsApp Integration** — Uses Google APIs (`googleapis`) alongside WhatsApp-compatible tooling to interact with WhatsApp chats.
- **Individual & Group Evaluation** — Separate evaluation scripts for single-user (`wap-eval.js`) and group-based (`wap-eval-group.js`) WhatsApp scenarios.
- **Prompt Configuration Modules** — Dedicated prompt files (`prompt.js`, `prompt-group.js`) for clean separation of prompt logic from evaluation logic.
- **Milestone-Based Evaluation** — Tracks progress across multiple development stages (e.g., `wap-eval-milestone-4.js`), enabling structured benchmarking.
- **HTTP Support** — Uses `axios` for any external API calls or webhook interactions.
- **Environment-Driven Config** — Relies on `dotenv` for securely managing API keys and secrets.

---

## Project Structure

```
WAP-Agent/
├── wap-eval.js               # Core evaluation script (individual chat)
├── wap-eval-group.js         # Evaluation script for group chats
├── wap-eval-milestone-4.js   # Milestone 4 evaluation variant
├── prompt.js                 # Prompt configuration for individual scenarios
├── prompt-group.js           # Prompt configuration for group scenarios
├── test.js                   # Test utilities / sanity checks
├── package.json              # Project metadata and dependencies
├── package-lock.json         # Locked dependency tree
└── .gitignore                # Git ignore rules
```

---

## 🛠️ Tech Stack

| Technology | Purpose |
|---|---|
| Node.js + TypeScript | Runtime and type safety |
| `@anthropic-ai/sdk` | Claude LLM integration |
| `openai` | GPT model integration |
| `googleapis` | Google API access (Sheets, Drive, etc.) |
| `axios` | HTTP client for external API calls |
| `dotenv` | Environment variable management |
| `tsx` | TypeScript execution without compilation step |

---

## Getting Started

### Prerequisites

- **Node.js** v18 or higher
- **npm** v9 or higher
- API keys for:
  - [Anthropic](https://console.anthropic.com/) (Claude)
  - [OpenAI](https://platform.openai.com/) (GPT)
  - [Google Cloud](https://console.cloud.google.com/) (if using Google APIs)

### Installation

```bash
# Clone the repository
git clone https://github.com/JACOBIAN01/WAP-Agent.git
cd WAP-Agent

# Install dependencies
npm install
```

### Configuration

Create a `.env` file in the project root and add your API keys:

```env
ANTHROPIC_API_KEY=your_anthropic_api_key_here
OPENAI_API_KEY=your_openai_api_key_here
GOOGLE_API_KEY=your_google_api_key_here
# Add any other required credentials
```

### Running the Agent

```bash
# Run the main evaluation script
npm start

# Or run specific scripts directly
node wap-eval.js          # Individual chat evaluation
node wap-eval-group.js    # Group chat evaluation
node wap-eval-milestone-4.js  # Milestone 4 evaluation
node test.js              # Run tests
```

---

## 📊 Evaluation Scripts

| Script | Description |
|---|---|
| `wap-eval.js` | Runs AI agent evaluation in a single/individual WhatsApp chat context |
| `wap-eval-group.js` | Runs evaluation across WhatsApp group scenarios with group-specific prompts |
| `wap-eval-milestone-4.js` | A milestone-specific evaluation variant representing a specific development phase |
| `test.js` | Utility tests for validating agent setup and connectivity |

---

## 💬 Prompt Modules

| Module | Description |
|---|---|
| `prompt.js` | Defines the system/user prompt structure used for individual chat evaluations |
| `prompt-group.js` | Defines the prompt structure optimized for multi-participant group conversations |

Separating prompts into their own modules makes it easy to iterate on prompt engineering independently from evaluation logic.

---

## 🔑 Environment Variables

| Variable | Required | Description |
|---|---|---|
| `ANTHROPIC_API_KEY` | ✅ Yes | API key for Anthropic Claude models |
| `OPENAI_API_KEY` | ✅ Yes | API key for OpenAI GPT models |
| `GOOGLE_API_KEY` | ⚠️ If using Google APIs | Google Cloud credentials |

---
- [OpenAI](https://openai.com/) for GPT APIs
- [Google](https://developers.google.com/) for the Google APIs Node.js client
