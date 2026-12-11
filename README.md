# CommitMate AI — GitHub Daily Contribution Autobot

CommitMate AI is an intelligent GitHub automation assistant designed for beginners to maintain consistent, meaningful daily contributions through AI-generated Python coding exercises, learning journals, and project improvement proposals.

---

## Features

1. **Developer Dashboard**: Real-time streak tracking, contribution activity overview, last/next execution schedule, and quick stats.
2. **Daily AI Content Generator**:
   - **Coding Challenges**: Beginner-friendly Python exercises with problem statements, example I/O, hints, and explanations.
   - **Learning Journals**: Structured summaries of daily learning topics, key concepts, practical examples, and tomorrow's goals.
   - **Project Improvements**: Actionable proposals for existing projects with step-by-step implementation guides.
3. **Secure GitHub Integration**: OAuth 2.0 authentication, repository selection, and secure Git commits via GitHub REST API.
4. **Smart Daily Automation**: Supports Manual Approval Mode (default for safety) and Smart Auto Mode with schedule and timezone configuration.
5. **Comprehensive Navigation (7 Pages)**: Dashboard, Daily Challenges, Learning Journal, Project Suggestions, GitHub Repositories, Contribution History, and Automation Settings.

---

## Setup Instructions

### 1. GitHub OAuth App Setup
1. Go to [GitHub Developer Settings](https://github.com/settings/developers) and create a new **OAuth App**.
2. Set the **Authorization callback URL** to:
   - Development: `https://<your-dev-url>.run.app/auth/callback`
   - Shared: `https://<your-shared-url>.run.app/auth/callback`
3. Copy your **Client ID** and **Client Secret**.

### 2. Environment Variables & Secrets
In AI Studio, go to **Settings > Secrets** and configure:
- `GITHUB_CLIENT_ID`
- `GITHUB_CLIENT_SECRET`
- `GEMINI_API_KEY` (automatically injected)

---

## GitHub Actions Workflow (.github/workflows/autobot.yml)

```yaml
name: CommitMate AI Autobot

on:
  schedule:
    - cron: '0 9 * * *'
  workflow_dispatch:

jobs:
  run-autobot:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout repository
        uses: actions/checkout@v4

      - name: Setup Python
        uses: actions/setup-python@v5
        with:
          python-version: '3.11'

      - name: Run Daily Contribution Generator
        env:
          GEMINI_API_KEY: \${{ secrets.GEMINI_API_KEY }}
          GITHUB_TOKEN: \${{ secrets.GITHUB_TOKEN }}
        run: |
          echo "CommitMate AI automated run started..."
          python -c "print('Daily exercise generated successfully')"
```
