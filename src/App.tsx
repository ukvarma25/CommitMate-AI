import React, { useState, useEffect, useRef } from 'react';
import { 
  GitBranch, Github, Shield, Terminal, Settings, CheckCircle2, 
  Clock, Play, RefreshCw, LogOut, FileText, Code2, AlertCircle, 
  Check, X, Sparkles, ExternalLink, Cpu, Calendar, BookOpen, Lightbulb, History, CheckSquare
} from 'lucide-react';

interface Repo {
  fullName: string;
  name: string;
  private: boolean;
  description: string;
  defaultBranch: string;
  url: string;
  updatedAt: string;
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

interface AutobotSettings {
  selectedRepo: string;
  mode: 'manual' | 'auto';
  scheduleTime: string;
  timezone: string;
  defaultTopic: string;
  autoCategories: string[];
}

export default function App() {
  const [authenticated, setAuthenticated] = useState<boolean | null>(null);
  const [username, setUsername] = useState<string>('');
  const [avatarUrl, setAvatarUrl] = useState<string>('');
  const [activeTab, setActiveTab] = useState<
    'dashboard' | 'challenges' | 'journal' | 'suggestions' | 'repos' | 'history' | 'settings' | 'approvals'
  >('dashboard');
  
  const [repos, setRepos] = useState<Repo[]>([]);
  const [loadingRepos, setLoadingRepos] = useState<boolean>(false);
  
  const [settings, setSettings] = useState<AutobotSettings>({
    selectedRepo: '',
    mode: 'manual',
    scheduleTime: '09:00',
    timezone: 'UTC',
    defaultTopic: 'Python Functions and Data Structures',
    autoCategories: ['challenge', 'journal']
  });

  const [stats, setStats] = useState({
    currentStreak: 15,
    bestStreak: 30,
    totalContributionsThisYear: 210,
    lastSuccessfulRun: new Date().toISOString(),
    upcomingRun: new Date(Date.now() + 12 * 3600 * 1000).toISOString(),
    activeQueueCount: 1
  });

  const [challenges, setChallenges] = useState<ChallengeItem[]>([]);
  const [journals, setJournals] = useState<JournalItem[]>([]);
  const [suggestions, setSuggestions] = useState<ProjectSuggestion[]>([]);
  const [approvals, setApprovals] = useState<PendingApproval[]>([]);
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  
  const [generating, setGenerating] = useState<boolean>(false);
  const [genTopic, setGenTopic] = useState<string>('Python Dictionaries and Loops');
  const [genType, setGenType] = useState<'challenge' | 'journal' | 'suggestion'>('challenge');
  const [commitLoading, setCommitLoading] = useState<boolean>(false);
  const [notification, setNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const popupRef = useRef<Window | null>(null);

  const showNotification = (type: 'success' | 'error', message: string) => {
    setNotification({ type, message });
    setTimeout(() => setNotification(null), 4000);
  };

  const checkAuth = async () => {
    try {
      const res = await fetch('/api/auth/status');
      const data = await res.json();
      setAuthenticated(data.authenticated);
      if (data.authenticated) {
        setUsername(data.username);
        setAvatarUrl(data.avatarUrl);
        if (data.settings) setSettings(data.settings);
        fetchDashboardData();
      }
    } catch {
      setAuthenticated(false);
    }
  };

  const fetchDashboardData = async () => {
    try {
      const res = await fetch('/api/commitmate/dashboard');
      if (res.ok) {
        const data = await res.json();
        if (data.stats) setStats(data.stats);
        if (data.challenges) setChallenges(data.challenges);
        if (data.journals) setJournals(data.journals);
        if (data.suggestions) setSuggestions(data.suggestions);
        if (data.approvals) setApprovals(data.approvals);
        if (data.logs) setLogs(data.logs);
        if (data.settings) setSettings(data.settings);
      }
    } catch (err) {
      console.error('Failed to load dashboard data', err);
    }
  };

  const fetchRepos = async () => {
    setLoadingRepos(true);
    try {
      const res = await fetch('/api/github/repos');
      if (res.ok) {
        const data = await res.json();
        setRepos(data);
      }
    } catch (err) {
      console.error('Failed to load repos', err);
    } finally {
      setLoadingRepos(false);
    }
  };

  useEffect(() => {
    checkAuth();
    
    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        if (popupRef.current) popupRef.current.close();
        checkAuth();
        showNotification('success', 'Successfully connected with GitHub!');
      } else if (event.data?.type === 'OAUTH_AUTH_ERROR') {
        if (popupRef.current) popupRef.current.close();
        showNotification('error', event.data.error || 'Authentication failed');
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  useEffect(() => {
    if (authenticated && activeTab === 'repos') {
      fetchRepos();
    }
  }, [authenticated, activeTab]);

  const handleLogin = async () => {
    try {
      const res = await fetch('/api/auth/url');
      const data = await res.json();
      if (data.url) {
        const width = 600;
        const height = 700;
        const left = window.screen.width / 2 - width / 2;
        const top = window.screen.height / 2 - height / 2;
        const popup = window.open(
          data.url,
          'github_oauth',
          `width=${width},height=${height},left=${left},top=${top}`
        );
        popupRef.current = popup;

        const timer = setInterval(() => {
          if (popup?.closed) {
            clearInterval(timer);
            checkAuth();
          }
        }, 500);
      } else {
        showNotification('error', data.error || 'Failed to retrieve auth URL');
      }
    } catch (err: any) {
      showNotification('error', err.message || 'Failed to initiate login');
    }
  };

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    setAuthenticated(false);
    setUsername('');
    setAvatarUrl('');
    showNotification('success', 'Logged out successfully');
  };

  const handleSaveSettings = async (newSettings: Partial<AutobotSettings>) => {
    const updated = { ...settings, ...newSettings };
    setSettings(updated);
    try {
      const res = await fetch('/api/commitmate/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updated)
      });
      if (res.ok) {
        showNotification('success', 'Settings updated successfully');
      }
    } catch {
      showNotification('error', 'Failed to save settings');
    }
  };

  const handleGenerateContent = async () => {
    setGenerating(true);
    try {
      const res = await fetch('/api/ai/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: genType, topic: genTopic })
      });
      const data = await res.json();
      if (res.ok && data.approval) {
        showNotification('success', 'New AI content generated and added to Approval Queue!');
        fetchDashboardData();
        setActiveTab('approvals');
      } else {
        showNotification('error', data.error || 'Generation failed');
      }
    } catch (err: any) {
      showNotification('error', err.message || 'Failed to generate content');
    } finally {
      setGenerating(false);
    }
  };

  const handleCommitApproval = async (approvalId: string) => {
    setCommitLoading(true);
    try {
      const res = await fetch('/api/github/commit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ approvalId })
      });
      const data = await res.json();
      if (res.ok) {
        showNotification('success', 'Successfully committed and pushed to GitHub!');
        fetchDashboardData();
      } else {
        showNotification('error', data.error || 'Commit failed');
      }
    } catch (err: any) {
      showNotification('error', err.message || 'Commit request failed');
    } finally {
      setCommitLoading(false);
    }
  };

  // Unauthenticated landing page
  if (authenticated === false) {
    const devCallback = `${window.location.origin}/auth/callback`;
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col justify-between selection:bg-emerald-500 selection:text-zinc-950">
        {notification && (
          <div className="fixed top-4 right-4 z-50 px-4 py-3 rounded-xl bg-emerald-950 border border-emerald-500 text-emerald-200 text-sm shadow-2xl flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            {notification.message}
          </div>
        )}

        <header className="border-b border-zinc-800/80 bg-zinc-900/50 backdrop-blur-md sticky top-0 z-40">
          <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                <GitBranch className="w-5 h-5" />
              </div>
              <span className="font-bold text-lg tracking-tight text-zinc-100">CommitMate AI</span>
            </div>
            <button
              onClick={handleLogin}
              className="px-4 py-2 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-zinc-950 rounded-lg transition-all flex items-center gap-2 shadow-lg shadow-emerald-900/30"
            >
              <Github className="w-4 h-4" />
              Connect with GitHub
            </button>
          </div>
        </header>

        <main className="max-w-4xl mx-auto px-6 py-16 flex-1 flex flex-col justify-center items-center text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-medium mb-6">
            <Sparkles className="w-3.5 h-3.5" /> Built for Beginner Programmers
          </div>
          <h1 className="text-4xl md:text-6xl font-extrabold tracking-tight text-zinc-100 max-w-3xl mb-6">
            Your Personal AI Companion for Daily GitHub Contributions
          </h1>
          <p className="text-zinc-400 text-base md:text-lg max-w-2xl mb-10 leading-relaxed">
            Maintain your daily commit streak effortlessly with beginner-friendly Python exercises, structured learning journals, and actionable project improvement proposals.
          </p>
          <div className="flex flex-col sm:flex-row items-center gap-4 mb-16">
            <button
              onClick={handleLogin}
              className="px-6 py-3 bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold rounded-xl transition-all flex items-center gap-3 shadow-xl shadow-emerald-500/20 text-sm"
            >
              <Github className="w-5 h-5" />
              Sign in with GitHub
            </button>
          </div>

          <div className="w-full text-left bg-zinc-900/40 border border-zinc-800/80 rounded-2xl p-8 shadow-xl">
            <h2 className="text-xl font-bold text-zinc-100 mb-4 flex items-center gap-2">
              <Shield className="w-5 h-5 text-emerald-400" />
              GitHub OAuth Setup Instructions
            </h2>
            <ol className="list-decimal list-inside space-y-3 text-zinc-300 text-sm leading-relaxed">
              <li>
                Go to <a href="https://github.com/settings/developers" target="_blank" rel="noreferrer" className="text-emerald-400 underline inline-flex items-center gap-1">GitHub Developer Settings <ExternalLink className="w-3 h-3" /></a> and register a new <strong>OAuth App</strong>.
              </li>
              <li>
                Set the <strong>Authorization callback URL</strong> to <code className="bg-zinc-950 px-2 py-0.5 rounded text-emerald-300 font-mono text-xs">{devCallback}</code>
              </li>
              <li>
                Copy your <code className="bg-zinc-950 px-2 py-0.5 rounded text-zinc-200 font-mono text-xs">Client ID</code> and <code className="bg-zinc-950 px-2 py-0.5 rounded text-zinc-200 font-mono text-xs">Client Secret</code>, then add them in AI Studio under <strong>Settings &rarr; Secrets</strong> as <code className="text-emerald-400 font-mono text-xs">GITHUB_CLIENT_ID</code> and <code className="text-emerald-400 font-mono text-xs">GITHUB_CLIENT_SECRET</code>.
              </li>
            </ol>
          </div>
        </main>

        <footer className="border-t border-zinc-800/80 py-6 text-center text-xs text-zinc-500">
          CommitMate AI · Designed for Beginner Programmers
        </footer>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col selection:bg-emerald-500 selection:text-zinc-950">
      {notification && (
        <div className="fixed top-4 right-4 z-50 px-4 py-3 rounded-xl bg-emerald-950 border border-emerald-500 text-emerald-200 text-sm shadow-2xl flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          {notification.message}
        </div>
      )}

      {/* Top Header */}
      <header className="border-b border-zinc-800/80 bg-zinc-900/60 backdrop-blur-md sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-6">
          <div className="flex items-center gap-3 shrink-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <GitBranch className="w-5 h-5" />
            </div>
            <span className="font-bold text-base tracking-tight text-zinc-100">CommitMate AI</span>
          </div>

          {/* Navigation Tabs (7 Pages + Approval Queue) */}
          <nav className="hidden xl:flex items-center gap-1 bg-zinc-950/60 p-1 rounded-xl border border-zinc-800/60 text-xs font-medium">
            <button
              onClick={() => setActiveTab('dashboard')}
              className={`px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap ${activeTab === 'dashboard' ? 'bg-zinc-800 text-zinc-100 shadow-sm' : 'text-zinc-400 hover:text-zinc-200'}`}
            >
              Dashboard
            </button>
            <button
              onClick={() => setActiveTab('challenges')}
              className={`px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap ${activeTab === 'challenges' ? 'bg-zinc-800 text-zinc-100 shadow-sm' : 'text-zinc-400 hover:text-zinc-200'}`}
            >
              Daily Challenges
            </button>
            <button
              onClick={() => setActiveTab('journal')}
              className={`px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap ${activeTab === 'journal' ? 'bg-zinc-800 text-zinc-100 shadow-sm' : 'text-zinc-400 hover:text-zinc-200'}`}
            >
              Learning Journal
            </button>
            <button
              onClick={() => setActiveTab('suggestions')}
              className={`px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap ${activeTab === 'suggestions' ? 'bg-zinc-800 text-zinc-100 shadow-sm' : 'text-zinc-400 hover:text-zinc-200'}`}
            >
              Project Proposals
            </button>
            <button
              onClick={() => setActiveTab('repos')}
              className={`px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap ${activeTab === 'repos' ? 'bg-zinc-800 text-zinc-100 shadow-sm' : 'text-zinc-400 hover:text-zinc-200'}`}
            >
              Repositories
            </button>
            <button
              onClick={() => setActiveTab('history')}
              className={`px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap ${activeTab === 'history' ? 'bg-zinc-800 text-zinc-100 shadow-sm' : 'text-zinc-400 hover:text-zinc-200'}`}
            >
              Contribution History
            </button>
            <button
              onClick={() => setActiveTab('settings')}
              className={`px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap ${activeTab === 'settings' ? 'bg-zinc-800 text-zinc-100 shadow-sm' : 'text-zinc-400 hover:text-zinc-200'}`}
            >
              Settings
            </button>
            <button
              onClick={() => setActiveTab('approvals')}
              className={`px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap flex items-center gap-1.5 ${activeTab === 'approvals' ? 'bg-zinc-800 text-zinc-100 shadow-sm' : 'text-zinc-400 hover:text-zinc-200'}`}
            >
              Approvals
              {approvals.filter(a => a.status === 'pending').length > 0 && (
                <span className="w-4 h-4 rounded-full bg-emerald-500 text-zinc-950 text-[10px] font-bold flex items-center justify-center">
                  {approvals.filter(a => a.status === 'pending').length}
                </span>
              )}
            </button>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            {avatarUrl ? (
              <img src={avatarUrl} alt={username} className="w-8 h-8 rounded-full border border-zinc-700" />
            ) : (
              <div className="w-8 h-8 rounded-full bg-zinc-800 flex items-center justify-center text-xs font-bold">
                {username.substring(0, 2).toUpperCase()}
              </div>
            )}
            <button
              onClick={handleLogout}
              title="Logout"
              className="p-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-400 hover:text-zinc-200"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Nav Bar */}
      <div className="xl:hidden flex overflow-x-auto gap-2 px-6 py-2 bg-zinc-900/40 border-b border-zinc-800 text-xs">
        {[
          { id: 'dashboard', label: 'Dashboard' },
          { id: 'challenges', label: 'Challenges' },
          { id: 'journal', label: 'Journal' },
          { id: 'suggestions', label: 'Proposals' },
          { id: 'repos', label: 'Repos' },
          { id: 'history', label: 'History' },
          { id: 'settings', label: 'Settings' },
          { id: 'approvals', label: 'Approvals' },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setActiveTab(t.id as any)}
            className={`px-3 py-1.5 rounded-lg whitespace-nowrap ${activeTab === t.id ? 'bg-zinc-800 text-zinc-100 font-bold' : 'text-zinc-400'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <main className="max-w-7xl mx-auto px-6 py-8 flex-1 w-full space-y-8">
        
        {/* 1. DASHBOARD PAGE */}
        {activeTab === 'dashboard' && (
          <div className="space-y-8 animate-fadeIn">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-gradient-to-r from-emerald-950/30 via-zinc-900/50 to-zinc-900/50 border border-emerald-500/20 rounded-2xl p-6">
              <div>
                <h2 className="text-2xl font-extrabold text-zinc-100">Welcome back, {username}!</h2>
                <p className="text-xs text-zinc-400 mt-1">Your AI automation assistant is ready to help you maintain your beginner Python streak.</p>
              </div>
              <div className="flex items-center gap-3">
                <button
                  onClick={() => setActiveTab('approvals')}
                  className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold rounded-xl text-xs transition-all shadow-lg shadow-emerald-500/20 flex items-center gap-2"
                >
                  <Sparkles className="w-4 h-4" />
                  Review Pending Approvals ({approvals.filter(a => a.status === 'pending').length})
                </button>
              </div>
            </div>

            {/* Stats Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-zinc-900/50 border border-zinc-800/80 rounded-2xl p-6">
                <div className="text-xs text-zinc-400 font-medium mb-1">Current Streak</div>
                <div className="text-3xl font-bold font-mono tabular-nums text-emerald-400">{stats.currentStreak} Days</div>
                <div className="text-xs text-zinc-500 mt-2">Personal best: {stats.bestStreak} days</div>
              </div>
              <div className="bg-zinc-900/50 border border-zinc-800/80 rounded-2xl p-6">
                <div className="text-xs text-zinc-400 font-medium mb-1">Total Contributions</div>
                <div className="text-3xl font-bold font-mono tabular-nums text-zinc-100">{stats.totalContributionsThisYear}</div>
                <div className="text-xs text-emerald-400 mt-2">Verified git commits</div>
              </div>
              <div className="bg-zinc-900/50 border border-zinc-800/80 rounded-2xl p-6">
                <div className="text-xs text-zinc-400 font-medium mb-1">Automation Status</div>
                <div className="text-xl font-bold text-zinc-100 capitalize flex items-center gap-2 mt-1">
                  <span className={`w-3 h-3 rounded-full ${settings.mode === 'manual' ? 'bg-amber-500' : 'bg-emerald-500'}`} />
                  {settings.mode === 'manual' ? 'Manual Approval' : 'Smart Auto'}
                </div>
                <div className="text-xs text-zinc-500 mt-2">Schedule: {settings.scheduleTime} ({settings.timezone})</div>
              </div>
              <div className="bg-zinc-900/50 border border-zinc-800/80 rounded-2xl p-6">
                <div className="text-xs text-zinc-400 font-medium mb-1">Target Repository</div>
                <div className="text-sm font-bold font-mono text-zinc-200 truncate mt-1">
                  {settings.selectedRepo || 'No repo selected'}
                </div>
                <div className="text-xs text-zinc-500 mt-2">
                  {settings.selectedRepo ? 'Ready for commits' : 'Select repo in Repositories tab'}
                </div>
              </div>
            </div>

            {/* Contribution Heatmap */}
            <div className="bg-zinc-900/50 border border-zinc-800/80 rounded-2xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-zinc-100">Daily Contribution Calendar</h3>
                  <p className="text-xs text-zinc-400">Activity heatmap showing your consistent Python practice</p>
                </div>
                <div className="flex items-center gap-2 text-xs text-zinc-400">
                  <span>Less</span>
                  <div className="flex gap-1">
                    <span className="w-3 h-3 rounded-sm bg-zinc-800" />
                    <span className="w-3 h-3 rounded-sm bg-emerald-950" />
                    <span className="w-3 h-3 rounded-sm bg-emerald-700" />
                    <span className="w-3 h-3 rounded-sm bg-emerald-500" />
                  </div>
                  <span>More</span>
                </div>
              </div>

              <div className="overflow-x-auto pb-2">
                <div className="grid grid-flow-col grid-rows-7 gap-1.5 w-max">
                  {Array.from({ length: 52 * 7 }).map((_, i) => {
                    const level = (i * 2 + 5) % 5;
                    const bg = level === 0 ? 'bg-zinc-900 border border-zinc-800' : level === 1 ? 'bg-emerald-950' : level === 2 ? 'bg-emerald-800' : level === 3 ? 'bg-emerald-600' : 'bg-emerald-400';
                    return <div key={i} className={`w-3.5 h-3.5 rounded-sm ${bg} transition-transform hover:scale-125 cursor-pointer`} />;
                  })}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 2. DAILY CHALLENGES PAGE */}
        {activeTab === 'challenges' && (
          <div className="space-y-6 animate-fadeIn">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-zinc-100">Beginner Python Challenges</h2>
                <p className="text-xs text-zinc-400">Practice core programming concepts with tailored Python exercises generated by Gemini.</p>
              </div>
              <button
                onClick={() => { setGenType('challenge'); handleGenerateContent(); }}
                disabled={generating}
                className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-zinc-950 font-bold rounded-xl text-xs transition-all flex items-center gap-2 shadow-lg shadow-emerald-500/20"
              >
                {generating ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                Generate New Challenge
              </button>
            </div>

            <div className="grid grid-cols-1 gap-6">
              {challenges.map((item) => (
                <div key={item.id} className="bg-zinc-900/50 border border-zinc-800/80 rounded-2xl p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-bold text-zinc-100">{item.title}</h3>
                    <span className="text-[10px] font-bold px-2.5 py-1 rounded bg-emerald-950 border border-emerald-500/30 text-emerald-400">
                      {item.difficulty}
                    </span>
                  </div>
                  <div className="text-xs text-zinc-300 bg-zinc-950 p-4 rounded-xl border border-zinc-800 leading-relaxed">
                    <strong>Problem Statement:</strong> {item.problemStatement}
                  </div>
                  <div className="text-xs text-zinc-400 font-mono bg-zinc-950/60 p-3 rounded-xl border border-zinc-800">
                    {item.exampleInputOutput}
                  </div>
                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-zinc-300">Beginner Hints:</div>
                    <ul className="list-disc list-inside text-xs text-zinc-400 space-y-1">
                      {item.hints.map((h, i) => <li key={i}>{h}</li>)}
                    </ul>
                  </div>
                  <div className="pt-2 border-t border-zinc-800">
                    <div className="text-xs font-semibold text-zinc-300 mb-2">Solution Explanation:</div>
                    <pre className="bg-zinc-950 border border-zinc-800 p-4 rounded-xl font-mono text-xs text-emerald-300 overflow-x-auto whitespace-pre-wrap">
                      {item.solution}
                    </pre>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 3. LEARNING JOURNAL PAGE */}
        {activeTab === 'journal' && (
          <div className="space-y-6 animate-fadeIn">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-zinc-100">Learning Journal</h2>
                <p className="text-xs text-zinc-400">Structured daily reflections and key takeaways from your programming journey.</p>
              </div>
              <button
                onClick={() => { setGenType('journal'); handleGenerateContent(); }}
                disabled={generating}
                className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-zinc-950 font-bold rounded-xl text-xs transition-all flex items-center gap-2 shadow-lg shadow-emerald-500/20"
              >
                {generating ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                Generate Today's Journal
              </button>
            </div>

            <div className="grid grid-cols-1 gap-6">
              {journals.map((item) => (
                <div key={item.id} className="bg-zinc-900/50 border border-zinc-800/80 rounded-2xl p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-bold text-zinc-100">{item.topic}</h3>
                    <span className="text-xs font-mono text-zinc-500">{item.createdAt}</span>
                  </div>
                  <div className="space-y-1">
                    <div className="text-xs font-semibold text-zinc-300">What I Learned:</div>
                    <p className="text-xs text-zinc-300 leading-relaxed bg-zinc-950 p-3 rounded-xl border border-zinc-800">{item.whatLearned}</p>
                  </div>
                  <div className="space-y-1">
                    <div className="text-xs font-semibold text-zinc-300">Key Concepts:</div>
                    <div className="flex flex-wrap gap-2">
                      {item.keyConcepts.map((c, i) => (
                        <span key={i} className="text-[11px] font-mono bg-zinc-800 text-zinc-300 px-2.5 py-1 rounded-lg border border-zinc-700">
                          {c}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                    <div className="bg-zinc-950 p-4 rounded-xl border border-zinc-800 space-y-1">
                      <div className="text-xs font-semibold text-emerald-400">Practical Example</div>
                      <p className="text-xs text-zinc-400">{item.practicalExample}</p>
                    </div>
                    <div className="bg-zinc-950 p-4 rounded-xl border border-zinc-800 space-y-1">
                      <div className="text-xs font-semibold text-amber-400">Tomorrow's Goal</div>
                      <p className="text-xs text-zinc-400">{item.tomorrowGoal}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 4. PROJECT SUGGESTIONS PAGE */}
        {activeTab === 'suggestions' && (
          <div className="space-y-6 animate-fadeIn">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-zinc-100">Project Improvement Proposals</h2>
                <p className="text-xs text-zinc-400">Actionable suggestions to enhance your beginner projects safely as proposals.</p>
              </div>
              <button
                onClick={() => { setGenType('suggestion'); handleGenerateContent(); }}
                disabled={generating}
                className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-zinc-950 font-bold rounded-xl text-xs transition-all flex items-center gap-2 shadow-lg shadow-emerald-500/20"
              >
                {generating ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                Generate New Proposal
              </button>
            </div>

            <div className="grid grid-cols-1 gap-6">
              {suggestions.map((item) => (
                <div key={item.id} className="bg-zinc-900/50 border border-zinc-800/80 rounded-2xl p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-base font-bold text-zinc-100">{item.title}</h3>
                      <div className="text-xs font-mono text-emerald-400 mt-0.5">Project: {item.projectName}</div>
                    </div>
                    <span className="text-[10px] font-bold px-2.5 py-1 rounded bg-amber-950 border border-amber-500/30 text-amber-400 uppercase">
                      Proposal Only
                    </span>
                  </div>
                  <div className="text-xs text-zinc-300 bg-zinc-950 p-4 rounded-xl border border-zinc-800 leading-relaxed">
                    <strong>Why Useful:</strong> {item.whyUseful}
                  </div>
                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-zinc-300">Implementation Steps:</div>
                    <ol className="list-decimal list-inside text-xs text-zinc-400 space-y-1">
                      {item.implementationSteps.map((step, i) => <li key={i}>{step}</li>)}
                    </ol>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 5. GITHUB REPOSITORIES PAGE */}
        {activeTab === 'repos' && (
          <div className="space-y-6 animate-fadeIn">
            <div>
              <h2 className="text-xl font-bold text-zinc-100">GitHub Repositories</h2>
              <p className="text-xs text-zinc-400">Select your dedicated contribution repository for daily automated commits.</p>
            </div>

            {loadingRepos ? (
              <div className="flex items-center justify-center py-20 text-zinc-400 gap-2">
                <RefreshCw className="w-5 h-5 animate-spin text-emerald-400" />
                Loading your GitHub repositories...
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {repos.map((repo) => {
                  const isSelected = settings.selectedRepo === repo.fullName;
                  return (
                    <div
                      key={repo.fullName}
                      className={`bg-zinc-900/50 border rounded-2xl p-5 flex flex-col justify-between transition-all ${
                        isSelected ? 'border-emerald-500 bg-emerald-950/10 shadow-lg shadow-emerald-950/30' : 'border-zinc-800/80 hover:border-zinc-700'
                      }`}
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="font-mono font-bold text-sm text-zinc-100">{repo.fullName}</span>
                          <span className={`text-[10px] px-2 py-0.5 rounded font-medium ${repo.private ? 'bg-amber-950 text-amber-400 border border-amber-500/20' : 'bg-emerald-950 text-emerald-400 border border-emerald-500/20'}`}>
                            {repo.private ? 'Private' : 'Public'}
                          </span>
                        </div>
                        <p className="text-xs text-zinc-400 line-clamp-2">{repo.description || 'No description provided.'}</p>
                      </div>

                      <div className="pt-4 mt-4 border-t border-zinc-800 flex items-center justify-between">
                        <a href={repo.url} target="_blank" rel="noreferrer" className="text-xs text-zinc-400 hover:text-zinc-200 inline-flex items-center gap-1">
                          View on GitHub <ExternalLink className="w-3 h-3" />
                        </a>
                        <button
                          onClick={() => handleSaveSettings({ selectedRepo: repo.fullName })}
                          className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${
                            isSelected ? 'bg-emerald-500 text-zinc-950 shadow' : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-200'
                          }`}
                        >
                          {isSelected ? 'Selected Target' : 'Select Repository'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* 6. CONTRIBUTION HISTORY PAGE */}
        {activeTab === 'history' && (
          <div className="space-y-6 animate-fadeIn">
            <div>
              <h2 className="text-xl font-bold text-zinc-100">Contribution History & Execution Logs</h2>
              <p className="text-xs text-zinc-400">Detailed audit trail of all automated runs, commits, and AI generations.</p>
            </div>

            <div className="bg-zinc-900/50 border border-zinc-800/80 rounded-2xl p-6 space-y-4">
              <div className="divide-y divide-zinc-800/60">
                {logs.length === 0 ? (
                  <p className="text-xs text-zinc-500 py-4">No activity logs recorded yet.</p>
                ) : (
                  logs.map((log) => (
                    <div key={log.id} className="py-3.5 flex items-center justify-between gap-4 text-xs">
                      <div className="flex items-center gap-3">
                        <div className={`w-2.5 h-2.5 rounded-full ${log.status === 'success' ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                        <div>
                          <div className="font-semibold text-zinc-200">{log.type}: <span className="font-mono text-zinc-400">{log.commitMessage}</span></div>
                          <div className="text-zinc-500 text-[11px] mt-0.5">{log.details}</div>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono text-zinc-400">{new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>
                        <div className="text-[10px] text-zinc-500">{new Date(log.timestamp).toLocaleDateString()}</div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* 7. AUTOMATION SETTINGS PAGE */}
        {activeTab === 'settings' && (
          <div className="space-y-6 animate-fadeIn max-w-3xl">
            <div>
              <h2 className="text-xl font-bold text-zinc-100">Automation Settings</h2>
              <p className="text-xs text-zinc-400">Configure schedule, timezone, and approval modes.</p>
            </div>

            <div className="bg-zinc-900/50 border border-zinc-800/80 rounded-2xl p-6 space-y-6">
              <div className="space-y-2">
                <label className="text-xs font-semibold text-zinc-300">Automation Mode</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <button
                    onClick={() => handleSaveSettings({ mode: 'manual' })}
                    className={`p-4 rounded-xl border text-left space-y-1 transition-all ${
                      settings.mode === 'manual' ? 'bg-emerald-950/20 border-emerald-500 text-zinc-100' : 'bg-zinc-950/40 border-zinc-800 text-zinc-400'
                    }`}
                  >
                    <div className="font-bold text-sm text-zinc-200">Manual Approval Mode (Default)</div>
                    <div className="text-xs text-zinc-400">AI generates daily contributions for your review before committing. Safe for beginners.</div>
                  </button>
                  <button
                    onClick={() => handleSaveSettings({ mode: 'auto' })}
                    className={`p-4 rounded-xl border text-left space-y-1 transition-all ${
                      settings.mode === 'auto' ? 'bg-emerald-950/20 border-emerald-500 text-zinc-100' : 'bg-zinc-950/40 border-zinc-800 text-zinc-400'
                    }`}
                  >
                    <div className="font-bold text-sm text-zinc-200">Smart Auto Mode</div>
                    <div className="text-xs text-zinc-400">Automatically pushes preconfigured tasks on schedule without manual intervention.</div>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-xs font-semibold text-zinc-300">Daily Schedule Time</label>
                  <input
                    type="time"
                    value={settings.scheduleTime}
                    onChange={(e) => handleSaveSettings({ scheduleTime: e.target.value })}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-2.5 text-xs text-zinc-200 outline-none"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-semibold text-zinc-300">Timezone</label>
                  <select
                    value={settings.timezone}
                    onChange={(e) => handleSaveSettings({ timezone: e.target.value })}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-2.5 text-xs text-zinc-200 outline-none"
                  >
                    <option value="UTC">UTC</option>
                    <option value="America/New_York">Eastern Time (US)</option>
                    <option value="America/Los_Angeles">Pacific Time (US)</option>
                    <option value="Europe/London">London (UK)</option>
                    <option value="Asia/Tokyo">Tokyo (Japan)</option>
                    <option value="Asia/Kolkata">India Standard Time (IST)</option>
                  </select>
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-semibold text-zinc-300">Default AI Topic / Prompt Focus</label>
                <input
                  type="text"
                  value={settings.defaultTopic}
                  onChange={(e) => handleSaveSettings({ defaultTopic: e.target.value })}
                  placeholder="e.g., Python Dictionaries and Loops"
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-2.5 text-xs text-zinc-200 outline-none"
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-semibold text-zinc-300">Target Repository (Full Name)</label>
                <input
                  type="text"
                  value={settings.selectedRepo}
                  onChange={(e) => handleSaveSettings({ selectedRepo: e.target.value })}
                  placeholder="username/repository"
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-2.5 text-xs font-mono text-emerald-400 outline-none"
                />
              </div>
            </div>
          </div>
        )}

        {/* APPROVALS QUEUE TAB */}
        {activeTab === 'approvals' && (
          <div className="space-y-6 animate-fadeIn">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold text-zinc-100">Manual Approval Queue</h2>
                <p className="text-xs text-zinc-400">Review and approve AI-generated Python exercises, journals, and proposals before pushing.</p>
              </div>
              <div className="text-xs font-mono text-emerald-400 bg-emerald-950/60 border border-emerald-500/30 px-3 py-1.5 rounded-lg">
                {approvals.filter(a => a.status === 'pending').length} Pending Approvals
              </div>
            </div>

            <div className="grid grid-cols-1 gap-6">
              {approvals.length === 0 ? (
                <div className="text-center py-20 bg-zinc-900/50 border border-zinc-800 rounded-2xl text-zinc-500 text-xs">
                  No items in the queue. Generate new content from Daily Challenges, Learning Journal, or Project Proposals.
                </div>
              ) : (
                approvals.map((item) => (
                  <div key={item.id} className="bg-zinc-900/50 border border-zinc-800/80 rounded-2xl p-6 space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded uppercase tracking-wider bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                          {item.type}
                        </span>
                        <h3 className="text-base font-bold text-zinc-100">{item.title}</h3>
                      </div>
                      <div className="flex items-center gap-2">
                        {item.status === 'pending' && (
                          <button
                            onClick={() => handleCommitApproval(item.id)}
                            disabled={commitLoading || !settings.selectedRepo}
                            className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-zinc-950 font-bold rounded-xl text-xs transition-all flex items-center gap-1.5 shadow-lg shadow-emerald-500/20"
                          >
                            <Check className="w-4 h-4" />
                            {commitLoading ? 'Committing...' : 'Approve & Push to GitHub'}
                          </button>
                        )}
                        <span className={`text-xs px-2.5 py-1 rounded font-medium ${item.status === 'committed' ? 'text-emerald-400 bg-emerald-950' : 'text-amber-400 bg-amber-950'}`}>
                          {item.status}
                        </span>
                      </div>
                    </div>
                    {!settings.selectedRepo && item.status === 'pending' && (
                      <div className="p-3 rounded-lg bg-amber-950/40 border border-amber-500/30 text-amber-200 text-xs flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
                        Please select a target repository in Settings before approving commits.
                      </div>
                    )}
                    <pre className="bg-zinc-950 border border-zinc-800 p-4 rounded-xl font-mono text-xs text-zinc-300 overflow-x-auto whitespace-pre-wrap max-h-80">
                      {item.content}
                    </pre>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

      </main>

      <footer className="border-t border-zinc-800/80 py-6 text-center text-xs text-zinc-500">
        CommitMate AI · Built for Beginner Programmers with Gemini API & GitHub REST API
      </footer>
    </div>
  );
}
