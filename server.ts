import express from 'express';
import { createServer as createViteServer } from 'vite';
import cookieParser from 'cookie-parser';
import crypto from 'crypto';
import path from 'path';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import dotenv from 'dotenv';

dotenv.config();

const app = express();
const PORT = 3000;

app.set('trust proxy', 1);
app.use(express.json());
app.use(cookieParser());

// In-memory TTL store for OAuth state nonces
const stateStore = new Map<string, { nonceHash: string; expiresAt: number }>();
setInterval(() => {
  const now = Date.now();
  for (const [key, val] of stateStore.entries()) {
    if (val.expiresAt < now) stateStore.delete(key);
  }
}, 60000);

interface AutobotSettings {
  selectedRepo: string;
  mode: 'manual' | 'auto';
  scheduleTime: string;
  timezone: string;
  defaultTopic: string;
  autoCategories: string[];
}

interface ChallengeItem {
  id: string;
  title: string;
  difficulty: 'Beginner' | 'Intermediate';
  problemStatement: string;
  exampleInputOutput: string;
  hints: string[];
  solution: string;
  createdAt: string;
}

interface JournalItem {
  id: string;
  topic: string;
  whatLearned: string;
  keyConcepts: string[];
  practicalExample: string;
  tomorrowGoal: string;
  createdAt: string;
}

interface ProjectSuggestion {
  id: string;
  title: string;
  projectName: string;
  whyUseful: string;
  implementationSteps: string[];
  status: 'proposal' | 'approved' | 'implemented';
  createdAt: string;
}

interface PendingApproval {
  id: string;
  title: string;
  type: 'challenge' | 'journal' | 'suggestion';
  filePath: string;
  commitMessage: string;
  content: string;
  createdAt: string;
  status: 'pending' | 'approved' | 'rejected' | 'committed';
}

interface ActivityLog {
  id: string;
  timestamp: string;
  type: string;
  repo: string;
  commitMessage: string;
  status: 'success' | 'failed' | 'manual_pending';
  details: string;
}

const userStore = new Map<string, {
  accessToken: string;
  username: string;
  avatarUrl: string;
  settings: AutobotSettings;
  challenges: ChallengeItem[];
  journals: JournalItem[];
  suggestions: ProjectSuggestion[];
  approvals: PendingApproval[];
  logs: ActivityLog[];
  generatedTopics: string[];
}>();

function getSessionUser(req: express.Request): string | null {
  const sessionToken = req.cookies?.oauth_session;
  if (!sessionToken) return null;
  return userStore.has(sessionToken) ? sessionToken : null;
}

function validateOrigin(req: express.Request, res: express.Response, next: express.NextFunction) {
  const origin = req.headers.origin;
  const appUrl = process.env.APP_URL;
  if (origin && appUrl && origin !== appUrl.replace(/\/$/, '')) {
    return res.status(403).json({ error: 'Origin verification failed' });
  }
  next();
}

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'commitmate-ai',
    }
  }
});

// OAuth: Get Auth URL
app.get('/api/auth/url', (req, res) => {
  const clientId = process.env.GITHUB_CLIENT_ID;
  const appUrl = process.env.APP_URL || `https://${req.headers.host}`;
  
  if (!clientId) {
    return res.status(500).json({ error: 'GitHub Client ID not configured. Please set GITHUB_CLIENT_ID in Secrets.' });
  }

  const state = crypto.randomBytes(16).toString('hex');
  const nonce = crypto.randomBytes(16).toString('hex');
  const nonceHash = crypto.createHash('sha256').update(nonce).digest('hex');

  stateStore.set(state, { nonceHash, expiresAt: Date.now() + 600000 });

  res.cookie('oauth_state_nonce', nonce, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    path: '/auth/callback',
    maxAge: 600000
  });

  const redirectUri = `${appUrl.replace(/\/$/, '')}/auth/callback`;
  const scope = 'repo user';
  const githubAuthUrl = `https://github.com/login/oauth/authorize?client_id=${clientId}&redirect_uri=${encodeURIComponent(redirectUri)}&scope=${encodeURIComponent(scope)}&state=${state}`;

  res.json({ url: githubAuthUrl });
});

const handleCallback = async (req: express.Request, res: express.Response) => {
  const { code, state } = req.query;
  const nonceCookie = req.cookies?.oauth_state_nonce;

  const errorHtml = (msg: string) => `
    <!doctype html>
    <html>
      <head><title>Authentication Error</title></head>
      <body style="font-family: sans-serif; text-align: center; padding-top: 50px; background: #09090b; color: #f43f5e;">
        <h2>Authentication Failed</h2>
        <p>${msg}</p>
        <script>
          if (window.opener) {
            window.opener.postMessage({ type: 'OAUTH_AUTH_ERROR', error: ${JSON.stringify(msg)} }, window.location.origin);
            setTimeout(() => window.close(), 2000);
          }
        </script>
      </body>
    </html>
  `;

  if (!code || !state || typeof code !== 'string' || typeof state !== 'string') {
    return res.status(400).send(errorHtml('Missing code or state parameters.'));
  }

  const storedState = stateStore.get(state);
  stateStore.delete(state);

  if (!storedState || storedState.expiresAt < Date.now() || !nonceCookie) {
    return res.status(400).send(errorHtml('Invalid or expired state token.'));
  }

  const computedHash = crypto.createHash('sha256').update(nonceCookie).digest('hex');
  const storedBuffer = Buffer.from(storedState.nonceHash, 'hex');
  const computedBuffer = Buffer.from(computedHash, 'hex');

  if (storedBuffer.length !== computedBuffer.length || !crypto.timingSafeEqual(storedBuffer, computedBuffer)) {
    return res.status(400).send(errorHtml('CSRF nonce verification failed.'));
  }

  const clientId = process.env.GITHUB_CLIENT_ID;
  const clientSecret = process.env.GITHUB_CLIENT_SECRET;
  const appUrl = process.env.APP_URL || `https://${req.headers.host}`;
  const redirectUri = `${appUrl.replace(/\/$/, '')}/auth/callback`;

  try {
    const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify({ client_id: clientId, client_secret: clientSecret, code, redirect_uri: redirectUri })
    });

    const tokenData = await tokenRes.json() as { access_token?: string; error_description?: string };
    if (!tokenData.access_token) {
      return res.status(500).send(errorHtml(tokenData.error_description || 'Failed to exchange code for GitHub token.'));
    }

    const userRes = await fetch('https://api.github.com/user', {
      headers: { 'Authorization': `Bearer ${tokenData.access_token}`, 'User-Agent': 'CommitMate-AI' }
    });

    const userData = await userRes.json() as { login?: string; avatar_url?: string };
    if (!userData.login) {
      return res.status(500).send(errorHtml('Failed to fetch GitHub user profile.'));
    }

    const sessionToken = crypto.randomBytes(32).toString('hex');
    const todayStr = new Date().toISOString().split('T')[0];

    userStore.set(sessionToken, {
      accessToken: tokenData.access_token,
      username: userData.login,
      avatarUrl: userData.avatar_url || '',
      settings: {
        selectedRepo: '',
        mode: 'manual',
        scheduleTime: '09:00',
        timezone: 'UTC',
        defaultTopic: 'Python Functions and List Comprehensions',
        autoCategories: ['challenge', 'journal']
      },
      challenges: [
        {
          id: 'chal-1',
          title: 'Palindrome Word Checker in Python',
          difficulty: 'Beginner',
          problemStatement: 'Write a Python function that checks whether a given string is a palindrome (reads the same forwards and backwards, ignoring spaces and case).',
          exampleInputOutput: 'Input: "A man a plan a canal Panama" -> Output: True',
          hints: ['Convert the string to lowercase', 'Remove spaces using .replace()', 'Compare string with its reverse [::-1]'],
          solution: `def is_palindrome(text):\n    clean = "".join(text.lower().split())\n    return clean == clean[::-1]\n\nprint(is_palindrome("Racecar"))  # True`,
          createdAt: todayStr
        }
      ],
      journals: [
        {
          id: 'jour-1',
          topic: 'Python String Manipulation & Slicing',
          whatLearned: 'Learned how to manipulate strings in Python using slicing notation [start:end:step], string methods like lower(), strip(), and split().',
          keyConcepts: ['String Slicing', 'Immutability', 'Built-in String Methods'],
          practicalExample: 'Reversing strings and extracting substrings efficiently without external libraries.',
          tomorrowGoal: 'Learn Python dictionaries and list comprehensions.',
          createdAt: todayStr
        }
      ],
      suggestions: [
        {
          id: 'sugg-1',
          title: 'Add Input Validation to CLI Calculator',
          projectName: 'python-calculator',
          whyUseful: 'Prevents crashes when users input letters instead of numbers, improving user experience for beginners.',
          implementationSteps: [
            'Wrap input parsing in a try-except ValueError block.',
            'Display a friendly error message and re-prompt the user.',
            'Add automated unit tests for invalid inputs.'
          ],
          status: 'proposal',
          createdAt: todayStr
        }
      ],
      approvals: [
        {
          id: 'appr-1',
          title: 'Daily Python Challenge & Learning Journal — ' + todayStr,
          type: 'challenge',
          filePath: `python_exercises/${todayStr}-palindrome.py`,
          commitMessage: `feat(python): add daily palindrome coding exercise for ${todayStr}`,
          content: `# Daily Python Challenge (${todayStr})\n\n## Problem: Palindrome Checker\nWrite a Python function that checks whether a given string is a palindrome.\n\n\`\`\`python\ndef is_palindrome(text):\n    clean = "".join(text.lower().split())\n    return clean == clean[::-1]\n\`\`\``,
          createdAt: new Date().toISOString(),
          status: 'pending'
        }
      ],
      logs: [
        {
          id: 'log-1',
          timestamp: new Date().toISOString(),
          type: 'System Initialization',
          repo: 'None selected',
          commitMessage: 'CommitMate AI initialized successfully',
          status: 'success',
          details: 'Connected securely via GitHub OAuth with beginner-friendly defaults.'
        }
      ],
      generatedTopics: ['Palindrome Word Checker', 'String Slicing']
    });

    res.cookie('oauth_session', sessionToken, {
      httpOnly: true,
      secure: true,
      sameSite: 'none',
      path: '/',
      maxAge: 30 * 24 * 60 * 60 * 1000
    });

    res.send(`
      <!doctype html>
      <html>
        <head><title>Authentication Successful</title></head>
        <body style="font-family: sans-serif; text-align: center; padding-top: 50px; background: #09090b; color: #10b981;">
          <h2>Authentication Successful!</h2>
          <p>Closing window and returning to CommitMate AI...</p>
          <script>
            if (window.opener) {
              window.opener.postMessage({ type: 'OAUTH_AUTH_SUCCESS' }, window.location.origin);
              window.close();
            } else {
              window.location.href = '/';
            }
          </script>
        </body>
      </html>
    `);
  } catch (err: any) {
    res.status(500).send(errorHtml(err.message || 'Internal token exchange error.'));
  }
};

app.get('/auth/callback', handleCallback);
app.get('/auth/callback/', handleCallback);

// Auth Status
app.get('/api/auth/status', (req, res) => {
  const sessionToken = getSessionUser(req);
  if (!sessionToken) return res.json({ authenticated: false });
  const user = userStore.get(sessionToken)!;
  res.json({
    authenticated: true,
    username: user.username,
    avatarUrl: user.avatarUrl,
    settings: user.settings
  });
});

app.post('/api/auth/logout', validateOrigin, (req, res) => {
  const sessionToken = getSessionUser(req);
  if (sessionToken) userStore.delete(sessionToken);
  res.clearCookie('oauth_session', { path: '/' });
  res.json({ success: true });
});

// Get User Repositories
app.get('/api/github/repos', async (req, res) => {
  const sessionToken = getSessionUser(req);
  if (!sessionToken) return res.status(401).json({ error: 'Unauthorized' });

  const user = userStore.get(sessionToken)!;
  try {
    const ghRes = await fetch('https://api.github.com/user/repos?sort=updated&per_page=100', {
      headers: {
        'Authorization': `Bearer ${user.accessToken}`,
        'User-Agent': 'CommitMate-AI',
        'Accept': 'application/vnd.github+json'
      }
    });

    if (!ghRes.ok) {
      const errText = await ghRes.text();
      return res.status(ghRes.status).json({ error: `GitHub API error: ${errText}` });
    }

    const repos = await ghRes.json() as Array<{ full_name: string; name: string; private: boolean; description: string; default_branch: string; html_url: string; updated_at: string }>;
    res.json(repos.map(r => ({
      fullName: r.full_name,
      name: r.name,
      private: r.private,
      description: r.description,
      defaultBranch: r.default_branch || 'main',
      url: r.html_url,
      updatedAt: r.updated_at
    })));
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to fetch repositories' });
  }
});

// Dashboard Data API
app.get('/api/commitmate/dashboard', (req, res) => {
  const sessionToken = getSessionUser(req);
  if (!sessionToken) return res.status(401).json({ error: 'Unauthorized' });

  const user = userStore.get(sessionToken)!;
  res.json({
    settings: user.settings,
    stats: {
      currentStreak: 15,
      bestStreak: 30,
      totalContributionsThisYear: 210,
      lastSuccessfulRun: user.logs.find(l => l.status === 'success')?.timestamp || new Date().toISOString(),
      upcomingRun: new Date(Date.now() + 12 * 3600 * 1000).toISOString(),
      activeQueueCount: user.approvals.filter(a => a.status === 'pending').length
    },
    challenges: user.challenges,
    journals: user.journals,
    suggestions: user.suggestions,
    approvals: user.approvals,
    logs: user.logs
  });
});

// Update Settings
app.post('/api/commitmate/settings', validateOrigin, (req, res) => {
  const sessionToken = getSessionUser(req);
  if (!sessionToken) return res.status(401).json({ error: 'Unauthorized' });

  const user = userStore.get(sessionToken)!;
  const { selectedRepo, mode, scheduleTime, timezone, defaultTopic, autoCategories } = req.body;

  if (selectedRepo !== undefined) user.settings.selectedRepo = selectedRepo;
  if (mode !== undefined) user.settings.mode = mode;
  if (scheduleTime !== undefined) user.settings.scheduleTime = scheduleTime;
  if (timezone !== undefined) user.settings.timezone = timezone;
  if (defaultTopic !== undefined) user.settings.defaultTopic = defaultTopic;
  if (autoCategories !== undefined) user.settings.autoCategories = autoCategories;

  res.json({ success: true, settings: user.settings });
});

// Generate Content via Gemini API with Strict Schema
app.post('/api/ai/generate', validateOrigin, async (req, res) => {
  const sessionToken = getSessionUser(req);
  if (!sessionToken) return res.status(401).json({ error: 'Unauthorized' });

  const user = userStore.get(sessionToken)!;
  const { type, topic } = req.body; // 'challenge' | 'journal' | 'suggestion'
  const promptTopic = topic || user.settings.defaultTopic;

  // Duplicate prevention check
  const isDuplicate = user.generatedTopics.some(t => t.toLowerCase() === promptTopic.toLowerCase());
  if (isDuplicate) {
    // Modify topic slightly to avoid repetition
    user.settings.defaultTopic = promptTopic + ' (Advanced Concepts)';
  }

  try {
    let systemInstruction = 'You are an expert programming mentor for beginners. Create beginner-friendly, high-quality Python exercises, learning journals, or project improvement proposals. Always return valid structured JSON.';
    let prompt = '';
    let responseSchema: any = null;

    if (type === 'challenge') {
      prompt = `Create a beginner-friendly Python coding challenge about: ${promptTopic}. Return JSON.`;
      responseSchema = {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          difficulty: { type: Type.STRING },
          problemStatement: { type: Type.STRING },
          exampleInputOutput: { type: Type.STRING },
          hints: { type: Type.ARRAY, items: { type: Type.STRING } },
          solution: { type: Type.STRING }
        },
        required: ['title', 'difficulty', 'problemStatement', 'exampleInputOutput', 'hints', 'solution']
      };
    } else if (type === 'journal') {
      prompt = `Create a structured learning journal entry for a beginner learning: ${promptTopic}. Return JSON.`;
      responseSchema = {
        type: Type.OBJECT,
        properties: {
          topic: { type: Type.STRING },
          whatLearned: { type: Type.STRING },
          keyConcepts: { type: Type.ARRAY, items: { type: Type.STRING } },
          practicalExample: { type: Type.STRING },
          tomorrowGoal: { type: Type.STRING }
        },
        required: ['topic', 'whatLearned', 'keyConcepts', 'practicalExample', 'tomorrowGoal']
      };
    } else {
      prompt = `Create a project improvement proposal for a beginner project about: ${promptTopic}. Return JSON.`;
      responseSchema = {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          projectName: { type: Type.STRING },
          whyUseful: { type: Type.STRING },
          implementationSteps: { type: Type.ARRAY, items: { type: Type.STRING } }
        },
        required: ['title', 'projectName', 'whyUseful', 'implementationSteps']
      };
    }

    const aiRes = await ai.models.generateContent({
      model: 'gemini-4-neon',
      contents: prompt,
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema,
        thinkingConfig: { thinkingLevel: ThinkingLevel.HIGH }
      }
    });

    const jsonText = aiRes.text || '{}';
    const parsed = JSON.parse(jsonText);
    const todayStr = new Date().toISOString().split('T')[0];

    let approvalItem: PendingApproval;

    if (type === 'challenge') {
      const item: ChallengeItem = {
        id: crypto.randomBytes(6).toString('hex'),
        title: parsed.title || 'Python Basics',
        difficulty: parsed.difficulty || 'Beginner',
        problemStatement: parsed.problemStatement || '',
        exampleInputOutput: parsed.exampleInputOutput || '',
        hints: parsed.hints || [],
        solution: parsed.solution || '',
        createdAt: todayStr
      };
      user.challenges.unshift(item);

      approvalItem = {
        id: crypto.randomBytes(8).toString('hex'),
        title: `Challenge: ${item.title}`,
        type: 'challenge',
        filePath: `python_exercises/${todayStr}-${item.title.toLowerCase().replace(/[^a-z0-9]/g, '_')}.py`,
        commitMessage: `feat(python): add daily exercise ${item.title}`,
        content: `# ${item.title}\n\n### Problem Statement\n${item.problemStatement}\n\n### Example\n${item.exampleInputOutput}\n\n### Solution\n\`\`\`python\n${item.solution}\n\`\`\``,
        createdAt: new Date().toISOString(),
        status: 'pending'
      };
    } else if (type === 'journal') {
      const item: JournalItem = {
        id: crypto.randomBytes(6).toString('hex'),
        topic: parsed.topic || promptTopic,
        whatLearned: parsed.whatLearned || '',
        keyConcepts: parsed.keyConcepts || [],
        practicalExample: parsed.practicalExample || '',
        tomorrowGoal: parsed.tomorrowGoal || '',
        createdAt: todayStr
      };
      user.journals.unshift(item);

      approvalItem = {
        id: crypto.randomBytes(8).toString('hex'),
        title: `Journal: ${item.topic}`,
        type: 'journal',
        filePath: `journals/${todayStr}-learning-journal.md`,
        commitMessage: `docs(journal): learning journal for ${item.topic}`,
        content: `# Learning Journal — ${todayStr}\n\n## Topic: ${item.topic}\n\n### What I Learned\n${item.whatLearned}\n\n### Key Concepts\n${item.keyConcepts.map((c: string) => `- ${c}`).join('\n')}\n\n### Practical Example\n${item.practicalExample}\n\n### Tomorrow's Goal\n${item.tomorrowGoal}`,
        createdAt: new Date().toISOString(),
        status: 'pending'
      };
    } else {
      const item: ProjectSuggestion = {
        id: crypto.randomBytes(6).toString('hex'),
        title: parsed.title || 'Project Improvement',
        projectName: parsed.projectName || 'my-project',
        whyUseful: parsed.whyUseful || '',
        implementationSteps: parsed.implementationSteps || [],
        status: 'proposal',
        createdAt: todayStr
      };
      user.suggestions.unshift(item);

      approvalItem = {
        id: crypto.randomBytes(8).toString('hex'),
        title: `Proposal: ${item.title}`,
        type: 'suggestion',
        filePath: `proposals/${todayStr}-${item.projectName}-improvement.md`,
        commitMessage: `chore(proposal): improvement proposal for ${item.projectName}`,
        content: `# Improvement Proposal: ${item.title}\n\n**Project**: ${item.projectName}\n\n### Why Useful\n${item.whyUseful}\n\n### Implementation Steps\n${item.implementationSteps.map((s: string, idx: number) => `${idx + 1}. ${s}`).join('\n')}`,
        createdAt: new Date().toISOString(),
        status: 'pending'
      };
    }

    user.approvals.unshift(approvalItem);
    user.generatedTopics.push(promptTopic);

    res.json({ success: true, approval: approvalItem });
  } catch (err: any) {
    console.error('AI Generation Error:', err);
    res.status(500).json({ error: err.message || 'Failed to generate content' });
  }
});

// Commit to GitHub
app.post('/api/github/commit', validateOrigin, async (req, res) => {
  const sessionToken = getSessionUser(req);
  if (!sessionToken) return res.status(401).json({ error: 'Unauthorized' });

  const user = userStore.get(sessionToken)!;
  const { approvalId } = req.body;

  const approval = user.approvals.find(a => a.id === approvalId);
  if (!approval) return res.status(404).json({ error: 'Approval item not found' });

  if (!user.settings.selectedRepo) {
    return res.status(400).json({ error: 'No target repository selected in automation settings.' });
  }

  const [owner, repo] = user.settings.selectedRepo.split('/');
  if (!owner || !repo) return res.status(400).json({ error: 'Invalid repository format.' });

  try {
    const checkRes = await fetch(`https://api.github.com/repos/${owner}/${repo}/contents/${approval.filePath}`, {
      headers: {
        'Authorization': `Bearer ${user.accessToken}`,
        'User-Agent': 'CommitMate-AI',
        'Accept': 'application/vnd.github+json'
      }
    });

    let sha: string | undefined = undefined;
    if (checkRes.status === 200) {
      const existingFile = await checkRes.json() as { sha?: string };
      sha = existingFile.sha;
    }

    const contentBase64 = Buffer.from(approval.content, 'utf-8').toString('base64');
    const commitRes = await fetch(`https://api.github.com/repos/${owner}/${repo}/contents/${approval.filePath}`, {
      method: 'PUT',
      headers: {
        'Authorization': `Bearer ${user.accessToken}`,
        'User-Agent': 'CommitMate-AI',
        'Accept': 'application/vnd.github+json',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        message: approval.commitMessage,
        content: contentBase64,
        sha
      })
    });

    if (!commitRes.ok) {
      const errData = await commitRes.text();
      return res.status(commitRes.status).json({ error: `GitHub Commit failed: ${errData}` });
    }

    approval.status = 'committed';

    user.logs.unshift({
      id: crypto.randomBytes(6).toString('hex'),
      timestamp: new Date().toISOString(),
      type: `Commit (${approval.type})`,
      repo: user.settings.selectedRepo,
      commitMessage: approval.commitMessage,
      status: 'success',
      details: `Successfully committed ${approval.filePath} to ${user.settings.selectedRepo}`
    });

    res.json({ success: true, message: 'Successfully committed to GitHub!' });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to commit file to GitHub' });
  }
});

// Reject approval
app.post('/api/approvals/:id/reject', validateOrigin, (req, res) => {
  const sessionToken = getSessionUser(req);
  if (!sessionToken) return res.status(401).json({ error: 'Unauthorized' });

  const user = userStore.get(sessionToken)!;
  const approval = user.approvals.find(a => a.id === req.params.id);
  if (!approval) return res.status(404).json({ error: 'Approval not found' });

  approval.status = 'rejected';
  res.json({ success: true });
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: process.env.DISABLE_HMR !== 'true' }
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.resolve(__dirname, 'dist')));
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CommitMate AI server running on http://localhost:${PORT}`);
  });
}

startServer();
