import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowLeftRight,
  CheckCircle2,
  Download,
  ExternalLink,
  FolderGit2,
  GitBranch,
  Link2,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Upload,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { useToast } from '../components/common/Toast';
import { CareerStorageService } from '../modules/careerSuite';
import {
  BRIDGE_VERSION,
  buildResumeForgeExportPayload,
  checkSkillMapConnection,
  collectSkillsFromWorkspace,
  decodeSkillMapExportPayload,
  getSkillMapApiUrl,
  getSkillMapBaseUrl,
  getSkillMapBridgeUrl,
  getSkillMapRoadmapUrl,
  getSkillMapSyncSnapshot,
  saveSkillMapSyncSnapshot,
  setSkillMapApiUrl,
  setSkillMapBaseUrl,
  type SkillMapBridgeStatus,
  type SkillMapExportPayload,
  type SkillMapSyncSnapshot,
} from '../services/skillMapBridge';

function categorizeSkill(category: string): keyof ReturnType<typeof useWorkspace>['masterProfile']['skills'] {
  const c = category.toLowerCase();
  if (c.includes('programming')) return 'languages';
  if (c.includes('web') || c.includes('mobile')) return 'frameworks';
  if (c.includes('database')) return 'databases';
  if (c.includes('cloud') || c.includes('devops')) return 'cloud';
  if (c.includes('software') || c.includes('cyber') || c.includes('tool')) return 'tools';
  return 'other';
}

function isValidHttpUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!/^https?:\/\//i.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function isValidApiUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/')) return !trimmed.startsWith('//');
  return isValidHttpUrl(trimmed);
}

export const SkillMapBridgePage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const { masterProfile, updateMasterProfile, resumes } = useWorkspace();
  const { showToast } = useToast();

  const [skillMapUrl, setSkillMapUrl] = useState<string>(() => getSkillMapBaseUrl());
  const [skillMapApiUrl, setSkillMapApiUrlState] = useState<string>(() => getSkillMapApiUrl());
  const [status, setStatus] = useState<SkillMapBridgeStatus>({ online: false });
  const [checking, setChecking] = useState(false);

  const [selectedResumeId, setSelectedResumeId] = useState<string>('');
  const [targetRole, setTargetRole] = useState<string>(() => {
    const fits = CareerStorageService.getJobFits();
    return fits[0]?.role || 'Full-Stack Software Engineer';
  });
  const [targetCompany, setTargetCompany] = useState<string>(() => {
    const fits = CareerStorageService.getJobFits();
    return fits[0]?.company || '';
  });
  const [missingSkillsText, setMissingSkillsText] = useState<string>(() => {
    const fits = CareerStorageService.getJobFits();
    if (fits[0]?.missingSkills?.length) return fits[0].missingSkills.join(', ');
    const plans = CareerStorageService.getUpskillPlans();
    if (plans[0]?.hardSkillGaps?.length) return plans[0].hardSkillGaps.map((g) => g.skill).join(', ');
    return 'Docker, Kubernetes, AWS, CI/CD';
  });

  const incomingFromUrl = useMemo(
    () => decodeSkillMapExportPayload(searchParams.get('payload')),
    [searchParams]
  );

  const [incomingPayload, setIncomingPayload] = useState<SkillMapExportPayload | null>(incomingFromUrl);
  const [jsonInput, setJsonInput] = useState('');
  const [mergeSkills, setMergeSkills] = useState(true);
  const [mergeProjects, setMergeProjects] = useState(true);
  const [mergeLinks, setMergeLinks] = useState(true);
  const [lastSnapshot, setLastSnapshot] = useState<SkillMapSyncSnapshot | null>(() =>
    getSkillMapSyncSnapshot()
  );

  useEffect(() => {
    if (incomingFromUrl) {
      setIncomingPayload(incomingFromUrl);
    }
  }, [incomingFromUrl]);

  const runHealthCheck = async (apiOverride?: string) => {
    setChecking(true);
    const res = await checkSkillMapConnection(apiOverride || skillMapApiUrl);
    setStatus(res);
    setChecking(false);
  };

  useEffect(() => {
    void runHealthCheck();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectedResume = resumes.find((r) => r.id === selectedResumeId) || null;
  const knownSkills = useMemo(
    () => collectSkillsFromWorkspace(masterProfile, selectedResume),
    [masterProfile, selectedResume]
  );
  const missingSkills = useMemo(
    () =>
      missingSkillsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    [missingSkillsText]
  );

  const handleSaveEndpoints = () => {
    if (!isValidHttpUrl(skillMapUrl)) {
      showToast('Enter a valid http:// or https:// SkillMap X Web URL.', 'error');
      return;
    }
    if (!isValidApiUrl(skillMapApiUrl)) {
      showToast('Enter a valid API URL starting with http://, https://, or /.', 'error');
      return;
    }
    const cleanWeb = skillMapUrl.trim().replace(/\/+$/, '');
    const cleanApi = skillMapApiUrl.trim().replace(/\/+$/, '');
    setSkillMapUrl(cleanWeb);
    setSkillMapApiUrlState(cleanApi);
    setSkillMapBaseUrl(cleanWeb);
    setSkillMapApiUrl(cleanApi);
    showToast('Saved SkillMap X endpoint configuration.', 'success');
    void runHealthCheck(cleanApi);
  };

  const handleLaunchBridge = () => {
    if (!isValidHttpUrl(skillMapUrl)) {
      showToast('Enter a valid http:// or https:// SkillMap X Web URL before launching.', 'error');
      return;
    }
    const cleanWeb = skillMapUrl.trim().replace(/\/+$/, '');
    setSkillMapUrl(cleanWeb);
    setSkillMapBaseUrl(cleanWeb);
    const url = getSkillMapBridgeUrl(missingSkills, targetRole, {
      company: targetCompany,
      profile: masterProfile,
      resume: selectedResume,
      knownSkills,
    });
    window.open(url, '_blank', 'noopener,noreferrer');
    showToast('Launched SkillMap X Bridge with your profile & skill gaps!', 'success');
  };

  const handleOpenRoadmap = () => {
    if (!isValidHttpUrl(skillMapUrl)) {
      showToast('Enter a valid http:// or https:// SkillMap X Web URL before opening the roadmap.', 'error');
      return;
    }
    const cleanWeb = skillMapUrl.trim().replace(/\/+$/, '');
    setSkillMapUrl(cleanWeb);
    setSkillMapBaseUrl(cleanWeb);
    const url = getSkillMapRoadmapUrl(missingSkills, targetRole, {
      company: targetCompany,
      profile: masterProfile,
      resume: selectedResume,
      knownSkills,
    });
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleDownloadExportJson = () => {
    const payload = buildResumeForgeExportPayload({
      missingSkills,
      role: targetRole,
      company: targetCompany,
      masterProfile,
      resume: selectedResume,
    });
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'resumeforge-skillmapx-bridge.json';
    a.click();
    URL.revokeObjectURL(url);
    showToast('Downloaded ResumeForge Bridge JSON payload.', 'success');
  };

  const handleLoadManualJson = () => {
    try {
      const parsed = JSON.parse(jsonInput) as Partial<SkillMapExportPayload>;
      if (!parsed || typeof parsed !== 'object' || !parsed.readiness) {
        throw new Error('Expected SkillMap X export JSON containing "readiness".');
      }
      setIncomingPayload({
        bridge_version: parsed.bridge_version || BRIDGE_VERSION,
        source: 'skillmapx',
        exported_at: parsed.exported_at || new Date().toISOString(),
        profile: parsed.profile || {
          full_name: '',
          email: '',
          degree: null,
          branch: null,
          college_name: null,
          location: null,
          graduation_year: null,
          github_url: null,
          portfolio_url: null,
          bio: null,
        },
        target_career: parsed.target_career || null,
        readiness: parsed.readiness,
        verified_skills: Array.isArray(parsed.verified_skills) ? parsed.verified_skills : [],
        self_reported_skills: Array.isArray(parsed.self_reported_skills) ? parsed.self_reported_skills : [],
        completed_projects: Array.isArray(parsed.completed_projects) ? parsed.completed_projects : [],
        evidence_highlights: Array.isArray(parsed.evidence_highlights) ? parsed.evidence_highlights : [],
        skill_gaps: Array.isArray(parsed.skill_gaps) ? parsed.skill_gaps : [],
      });
      showToast('Loaded SkillMap X export preview. Review and confirm merge below.', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Invalid JSON payload.', 'error');
    }
  };

  const handleMergeIntoMasterProfile = () => {
    if (!incomingPayload) return;

    const updatedProfile = {
      ...masterProfile,
      personalInfo: { ...masterProfile.personalInfo },
      skills: {
        languages: [...masterProfile.skills.languages],
        frameworks: [...masterProfile.skills.frameworks],
        libraries: [...masterProfile.skills.libraries],
        databases: [...masterProfile.skills.databases],
        cloud: [...masterProfile.skills.cloud],
        tools: [...masterProfile.skills.tools],
        other: [...masterProfile.skills.other],
      },
      projects: [...masterProfile.projects],
      updatedAt: new Date().toISOString(),
    };

    let addedSkills = 0;
    let addedProjects = 0;

    if (mergeSkills) {
      const existingLower = new Set(
        Object.values(updatedProfile.skills)
          .flat()
          .map((s) => s.toLowerCase())
      );
      incomingPayload.verified_skills.forEach((vs) => {
        const cleanName = vs.name.trim();
        if (!cleanName || existingLower.has(cleanName.toLowerCase())) return;
        const bucket = categorizeSkill(vs.category);
        updatedProfile.skills[bucket].push(cleanName);
        existingLower.add(cleanName.toLowerCase());
        addedSkills += 1;
      });
    }

    if (mergeProjects) {
      const existingProjTitles = new Set(
        updatedProfile.projects.map((p) => p.name.trim().toLowerCase())
      );
      incomingPayload.completed_projects.forEach((cp) => {
        if (!cp.title || existingProjTitles.has(cp.title.trim().toLowerCase())) return;
        const highlights = [
          `Completed verified ${cp.difficulty} proof-of-work project on SkillMap X.`,
          ...(typeof cp.score === 'number' && Number.isFinite(cp.score)
            ? [`Verified evaluation score: ${Math.round(cp.score)}/100.`]
            : []),
          ...(cp.deliverables || []).slice(0, 2).map((d) => `Delivered: ${d}`),
        ];
        const githubUrl = cp.repo_url && isValidHttpUrl(cp.repo_url) ? cp.repo_url.trim() : undefined;
        const demoUrl = cp.demo_url && isValidHttpUrl(cp.demo_url) ? cp.demo_url.trim() : undefined;
        updatedProfile.projects.push({
          id: `smx_proj_${cp.id || Date.now()}`,
          name: cp.title,
          description: cp.description || `Verified ${cp.difficulty} proof-of-work project completed on SkillMap X.`,
          ...(githubUrl ? { githubUrl } : {}),
          ...(demoUrl ? { url: demoUrl } : {}),
          technologies: Array.isArray(cp.technologies) ? cp.technologies : [],
          highlights,
          date: new Date().toISOString().slice(0, 7),
        });
        existingProjTitles.add(cp.title.trim().toLowerCase());
        addedProjects += 1;
      });
    }

    if (mergeLinks) {
      if (
        incomingPayload.profile.github_url &&
        isValidHttpUrl(incomingPayload.profile.github_url) &&
        !updatedProfile.personalInfo.github
      ) {
        updatedProfile.personalInfo.github = incomingPayload.profile.github_url.trim();
      }
      if (
        incomingPayload.profile.portfolio_url &&
        isValidHttpUrl(incomingPayload.profile.portfolio_url) &&
        !updatedProfile.personalInfo.portfolio
      ) {
        updatedProfile.personalInfo.portfolio = incomingPayload.profile.portfolio_url.trim();
      }
    }

    updateMasterProfile(updatedProfile);
    if (incomingPayload.skill_gaps.length > 0) {
      setMissingSkillsText(incomingPayload.skill_gaps.map((g) => g.skill_name).join(', '));
    }
    const snap = saveSkillMapSyncSnapshot(incomingPayload);
    setLastSnapshot(snap);
    showToast(
      `Synced! Added ${addedSkills} verified skill(s) and ${addedProjects} project(s) to Master Profile.`,
      'success'
    );
  };

  return (
    <div className="min-h-dvh bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 pb-28">
      {/* Header Bar */}
      <div className="border-b border-slate-200 dark:border-white/[0.08] bg-white/95 dark:bg-[#0b0d13]/90 sticky top-16 z-30 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center space-x-3">
            <Link
              to="/dashboard"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.05] transition-colors"
              title="Back to Dashboard"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div>
              <div className="flex items-center space-x-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-cyan-600 dark:text-cyan-400 font-mono">
                  Ecosystem Bridge v{BRIDGE_VERSION}
                </span>
                <span className="text-slate-300 dark:text-slate-700">•</span>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Bidirectional Career Intelligence Sync
                </span>
              </div>
              <h1 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <ArrowLeftRight className="w-5 h-5 text-cyan-500" />
                ResumeForge ↔ SkillMap X Bridge
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-mono font-semibold border ${
                status.online
                  ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                  : 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
              }`}
            >
              {status.online ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
              <span>
                {checking
                  ? 'Checking...'
                  : status.online
                    ? `SkillMap X API Online (${status.latencyMs ?? 0}ms)`
                    : 'SkillMap X API Offline (Deep-Link Mode)'}
              </span>
            </span>
            <button
              type="button"
              onClick={() => void runHealthCheck()}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              title="Re-check SkillMap X connection"
            >
              <RefreshCw className={`w-4 h-4 ${checking ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
        {/* Connection Settings Card */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200/80 dark:border-white/[0.08] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Link2 className="w-4 h-4 text-cyan-500" />
                SkillMap X Endpoints &amp; Live Catalog Status
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Configure your local or deployed SkillMap X web app and FastAPI backend URLs.
              </p>
            </div>
            {status.online && status.catalog && (
              <div className="flex flex-wrap gap-2 text-[11px] font-mono">
                <span className="px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                  {status.catalog.careers} Careers
                </span>
                <span className="px-2 py-0.5 rounded bg-cyan-50 dark:bg-cyan-950/50 text-cyan-700 dark:text-cyan-300 border border-cyan-200 dark:border-cyan-800">
                  {status.catalog.skills} Skills
                </span>
                <span className="px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                  {status.catalog.project_templates} Projects
                </span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-5">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                SkillMap X Web URL
              </label>
              <input
                value={skillMapUrl}
                onChange={(e) => setSkillMapUrl(e.target.value)}
                placeholder="http://localhost:5173"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-mono text-slate-900 dark:text-slate-100"
              />
            </div>
            <div className="md:col-span-5">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                SkillMap X API Base URL
              </label>
              <input
                value={skillMapApiUrl}
                onChange={(e) => setSkillMapApiUrlState(e.target.value)}
                placeholder="http://localhost:8000/api/v1"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-mono text-slate-900 dark:text-slate-100"
              />
            </div>
            <div className="md:col-span-2">
              <button
                type="button"
                onClick={handleSaveEndpoints}
                className="w-full px-3 py-2 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-xs font-bold hover:opacity-90 transition-opacity cursor-pointer"
              >
                Save &amp; Test
              </button>
            </div>
          </div>
        </div>

        {/* Last Synced Readiness Snapshot */}
        {lastSnapshot && (
          <div className="bg-gradient-to-r from-cyan-950 via-slate-900 to-indigo-950 text-white rounded-2xl p-5 border border-cyan-500/30 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs font-mono text-cyan-300 uppercase">
                <ShieldCheck className="w-4 h-4" />
                <span>Latest Verified SkillMap X Sync</span>
              </div>
              <p className="text-sm font-bold">
                {lastSnapshot.targetCareerTitle} — {lastSnapshot.overallReadiness}% Readiness •{' '}
                {lastSnapshot.evidenceConfidence}% Evidence Confidence
              </p>
              <p className="text-xs text-slate-300">
                {lastSnapshot.verifiedSkillCount} verified skills • {lastSnapshot.completedProjectCount} proof-of-work projects • Synced{' '}
                {new Date(lastSnapshot.syncedAt).toLocaleString()}
              </p>
            </div>
            <Link
              to="/profile"
              className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold border border-white/15"
            >
              View Master Profile →
            </Link>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* LEFT: Export ResumeForge -> SkillMap X */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200/80 dark:border-white/[0.08] space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Send className="w-4 h-4 text-indigo-500" />
                1. Send Profile &amp; Gaps to SkillMap X
              </h2>
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-300">
                {knownSkills.length} KNOWN SKILLS
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Source Resume
                </label>
                <select
                  value={selectedResumeId}
                  onChange={(e) => setSelectedResumeId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                >
                  <option value="">Master Profile (Default)</option>
                  {resumes.filter((r) => !r.isTrash).map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Target Company (Optional)
                </label>
                <input
                  value={targetCompany}
                  onChange={(e) => setTargetCompany(e.target.value)}
                  placeholder="e.g. Stripe"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Target Role
              </label>
              <input
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value)}
                placeholder="e.g. Senior Full-Stack Engineer"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Missing Skills / Gaps to Map (comma-separated)
              </label>
              <textarea
                rows={2}
                value={missingSkillsText}
                onChange={(e) => setMissingSkillsText(e.target.value)}
                placeholder="Docker, Kubernetes, AWS, PostgreSQL"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-mono text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-white/[0.06] text-xs space-y-1">
              <div className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-cyan-500" />
                <span>What transfers safely:</span>
              </div>
              <p className="text-slate-500 dark:text-slate-400 text-[11px] leading-relaxed">
                Transfers your target role, known skills (recorded strictly as <code>self_reported</code>{' '}
                baseline in SkillMap X), missing skill gaps ({missingSkills.length}), and optional public links
                (GitHub / Portfolio). No passwords, API keys, or private tokens ever leave ResumeForge.
              </p>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={handleLaunchBridge}
                className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-600 hover:from-indigo-500 hover:to-cyan-500 text-white text-xs font-bold shadow-sm flex items-center gap-1.5 cursor-pointer"
              >
                <span>Open SkillMap X Bridge</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleOpenRoadmap}
                className="px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <GitBranch className="w-3.5 h-3.5" />
                <span>Skill Graph View</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadExportJson}
                className="px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download JSON</span>
              </button>
            </div>
          </div>

          {/* RIGHT: Import Verified Skills from SkillMap X */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200/80 dark:border-white/[0.08] space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Upload className="w-4 h-4 text-emerald-500" />
                2. Import Verified Data from SkillMap X
              </h2>
              {incomingPayload && (
                <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                  READY TO MERGE
                </span>
              )}
            </div>

            {incomingPayload ? (
              <div className="space-y-4 rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/40 dark:bg-emerald-950/20 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-slate-900 dark:text-white">
                      {incomingPayload.target_career?.title || incomingPayload.readiness.career_title}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Readiness: <strong>{incomingPayload.readiness.overall_readiness}%</strong> • Confidence:{' '}
                      <strong>{incomingPayload.readiness.evidence_confidence}%</strong>
                    </p>
                  </div>
                  <span className="text-[10px] font-mono text-emerald-700 dark:text-emerald-300">
                    v{incomingPayload.bridge_version}
                  </span>
                </div>

                {/* Verified Skills */}
                <div className="space-y-1.5">
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={mergeSkills}
                      onChange={(e) => setMergeSkills(e.target.checked)}
                    />
                    <span>
                      Merge Verified Skills ({incomingPayload.verified_skills.length})
                    </span>
                  </label>
                  <div className="flex flex-wrap gap-1.5 pl-5">
                    {incomingPayload.verified_skills.length > 0 ? (
                      incomingPayload.verified_skills.map((s) => (
                        <span
                          key={s.skill_id}
                          className="px-2 py-0.5 rounded-md text-[10px] font-mono bg-white dark:bg-slate-900 border border-emerald-300/70 dark:border-emerald-700/60 text-emerald-700 dark:text-emerald-300"
                        >
                          ✓ {s.name} ({Math.round(s.verified_proficiency * 100)}%)
                        </span>
                      ))
                    ) : (
                      <span className="text-[11px] text-slate-500 italic">No verified skills in payload yet.</span>
                    )}
                  </div>
                </div>

                {/* Completed Projects */}
                <div className="space-y-1.5">
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={mergeProjects}
                      onChange={(e) => setMergeProjects(e.target.checked)}
                    />
                    <span className="flex items-center gap-1">
                      <FolderGit2 className="w-3.5 h-3.5 text-indigo-500" />
                      Merge Completed Projects ({incomingPayload.completed_projects.length})
                    </span>
                  </label>
                  {incomingPayload.completed_projects.length > 0 && (
                    <ul className="pl-5 space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                      {incomingPayload.completed_projects.map((p) => (
                        <li key={p.id}>
                          • <strong>{p.title}</strong> ({p.difficulty})
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* Public Links */}
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={mergeLinks}
                    onChange={(e) => setMergeLinks(e.target.checked)}
                  />
                  <span>Fill missing GitHub / Portfolio links from SkillMap X</span>
                </label>

                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleMergeIntoMasterProfile}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Merge into Master Profile</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIncomingPayload(null)}
                    className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40 p-4">
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Click <strong>&quot;Send to ResumeForge&quot;</strong> inside SkillMap X&apos;s Bridge page to
                  auto-load your verified skills and projects here — or paste your downloaded{' '}
                  <code>skillmapx-verified-export.json</code> below:
                </p>
                <textarea
                  rows={5}
                  value={jsonInput}
                  onChange={(e) => setJsonInput(e.target.value)}
                  placeholder='{"bridge_version":"1.0","source":"skillmapx","readiness":{"overall_readiness":65,...}}'
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 text-xs font-mono text-slate-900 dark:text-slate-100"
                />
                <button
                  type="button"
                  onClick={handleLoadManualJson}
                  disabled={!jsonInput.trim()}
                  className="px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  Preview Export JSON
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
