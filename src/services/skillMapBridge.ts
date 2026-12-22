// ============================================================
// SKILLMAP X BIDIRECTIONAL BRIDGE SERVICE — ResumeForge 2026
// Contract v1.0 connecting ResumeForge <-> SkillMap X
// ============================================================

import type { MasterProfile, ResumeData } from '@/data/types';

export const BRIDGE_VERSION = '1.0';
const SKILLMAP_URL_KEY = 'resumeforge_skillmap_url';
const SKILLMAP_API_URL_KEY = 'resumeforge_skillmap_api_url';
const SKILLMAP_SYNC_SNAPSHOT_KEY = 'resumeforge_skillmap_sync_snapshot';

export interface SkillMapBridgeStatus {
  online: boolean;
  latencyMs?: number;
  bridgeVersion?: string;
  localDevAuthEnabled?: boolean;
  catalog?: {
    careers: number;
    skills: number;
    project_templates: number;
  };
  error?: string;
}

export interface ResumeForgeBridgeExport {
  source: 'resumeforge';
  bridge_version: string;
  candidate_name?: string;
  email?: string;
  degree?: string;
  institution?: string;
  github_url?: string;
  portfolio_url?: string;
  summary?: string;
  target_role?: string;
  target_company?: string;
  known_skills: string[];
  missing_skills: string[];
  return_url: string;
}

export interface SkillMapVerifiedSkill {
  skill_id: string;
  slug: string;
  name: string;
  category: string;
  verified_proficiency: number;
  confidence_score: number;
  self_reported_level: number;
  verification_tier: string;
  last_assessed_at: string | null;
}

export interface SkillMapCompletedProject {
  id: string;
  title: string;
  difficulty: string;
  description: string;
  technologies: string[];
  deliverables: string[];
  status: string;
  repo_url?: string | null;
  demo_url?: string | null;
  score?: number | null;
}

export interface SkillMapExportPayload {
  bridge_version: string;
  source: 'skillmapx';
  exported_at: string;
  profile: {
    full_name: string;
    email: string;
    degree: string | null;
    branch: string | null;
    college_name: string | null;
    location: string | null;
    graduation_year: number | null;
    github_url: string | null;
    portfolio_url: string | null;
    bio: string | null;
  };
  target_career: {
    id: string;
    slug: string;
    title: string;
    category: string;
  } | null;
  readiness: {
    career_title: string;
    overall_readiness: number;
    technical_competency: number;
    foundational_competency: number;
    evidence_confidence: number;
    skills_assessed_count: number;
    skills_total_count: number;
  };
  verified_skills: SkillMapVerifiedSkill[];
  self_reported_skills: SkillMapVerifiedSkill[];
  completed_projects: SkillMapCompletedProject[];
  evidence_highlights: Array<{
    id: string;
    skill_name: string;
    evidence_type: string;
    score: number;
    verification_tier: string;
    created_at: string;
  }>;
  skill_gaps: Array<{
    skill_name: string;
    skill_slug: string;
    gap: number;
    verified_proficiency: number;
    recommended_proficiency: number;
  }>;
}

export interface SkillMapSyncSnapshot {
  syncedAt: string;
  overallReadiness: number;
  evidenceConfidence: number;
  targetCareerTitle: string;
  verifiedSkillCount: number;
  completedProjectCount: number;
  remainingGaps: string[];
}

export interface SkillMapLinkOptions {
  knownSkills?: string[];
  company?: string;
  profile?: MasterProfile | null;
  resume?: ResumeData | null;
}

function normalizeBaseUrl(raw: string): string {
  return raw.trim().replace(/\/+$/, '');
}

export const getSkillMapBaseUrl = (): string => {
  try {
    const stored = localStorage.getItem(SKILLMAP_URL_KEY);
    if (stored && /^https?:\/\//i.test(stored)) {
      return normalizeBaseUrl(stored);
    }
  } catch {
    // ignore storage errors
  }
  const envUrl = import.meta.env?.VITE_SKILLMAP_URL as string | undefined;
  return normalizeBaseUrl(envUrl || 'http://localhost:5173');
};

export const setSkillMapBaseUrl = (url: string): void => {
  const clean = normalizeBaseUrl(url);
  try {
    if (clean && /^https?:\/\//i.test(clean)) {
      localStorage.setItem(SKILLMAP_URL_KEY, clean);
    } else {
      localStorage.removeItem(SKILLMAP_URL_KEY);
    }
  } catch {
    // ignore storage errors
  }
};

export const getSkillMapApiUrl = (): string => {
  try {
    const stored = localStorage.getItem(SKILLMAP_API_URL_KEY);
    if (stored && (/^https?:\/\//i.test(stored) || stored.startsWith('/'))) {
      return normalizeBaseUrl(stored);
    }
  } catch {
    // ignore storage errors
  }
  const envUrl = import.meta.env?.VITE_SKILLMAP_API_URL as string | undefined;
  if (envUrl) return normalizeBaseUrl(envUrl);
  return import.meta.env?.DEV ? '/skillmap-api' : 'http://localhost:8000/api/v1';
};

export const setSkillMapApiUrl = (url: string): void => {
  const clean = normalizeBaseUrl(url);
  try {
    if (clean && (/^https?:\/\//i.test(clean) || clean.startsWith('/'))) {
      localStorage.setItem(SKILLMAP_API_URL_KEY, clean);
    } else {
      localStorage.removeItem(SKILLMAP_API_URL_KEY);
    }
  } catch {
    // ignore storage errors
  }
};

export function collectSkillsFromWorkspace(
  masterProfile?: MasterProfile | null,
  resume?: ResumeData | null
): string[] {
  const seen = new Set<string>();
  const add = (raw?: string) => {
    const cleaned = (raw || '').trim();
    if (cleaned) seen.add(cleaned);
  };

  if (resume && Array.isArray(resume.skills)) {
    resume.skills.forEach((group) => {
      if (Array.isArray(group.items)) group.items.forEach(add);
    });
  }
  if (masterProfile?.skills) {
    Object.values(masterProfile.skills).forEach((arr) => {
      if (Array.isArray(arr)) arr.forEach(add);
    });
  }
  return Array.from(seen);
}

export function buildResumeForgeExportPayload(params: {
  missingSkills?: string[];
  role?: string;
  company?: string;
  masterProfile?: MasterProfile | null;
  resume?: ResumeData | null;
}): ResumeForgeBridgeExport {
  const { missingSkills = [], role = '', company = '', masterProfile, resume } = params;
  const knownSkills = collectSkillsFromWorkspace(masterProfile, resume);
  const firstEdu = resume?.education?.[0] || masterProfile?.education?.[0];
  const githubProfile = resume?.basics?.profiles?.find((p) =>
    p.network?.toLowerCase().includes('github')
  )?.url;

  return {
    source: 'resumeforge',
    bridge_version: BRIDGE_VERSION,
    candidate_name: resume?.basics?.name || masterProfile?.personalInfo?.fullName || undefined,
    email: resume?.basics?.email || masterProfile?.personalInfo?.email || undefined,
    degree: firstEdu?.degree || undefined,
    institution: firstEdu?.institution || undefined,
    github_url: githubProfile || masterProfile?.personalInfo?.github || undefined,
    portfolio_url:
      resume?.basics?.url ||
      masterProfile?.personalInfo?.portfolio ||
      masterProfile?.personalInfo?.website ||
      undefined,
    summary: (resume?.basics?.summary || masterProfile?.personalInfo?.summary || '').slice(0, 600) || undefined,
    target_role: role || resume?.targetRole || resume?.meta?.targetRole || undefined,
    target_company: company || resume?.targetCompany || resume?.meta?.targetCompany || undefined,
    known_skills: knownSkills.slice(0, 60),
    missing_skills: missingSkills.slice(0, 40),
    return_url: typeof window !== 'undefined' ? `${window.location.origin}/skillmap-bridge` : 'http://localhost:3000/skillmap-bridge',
  };
}

export function encodeBridgePayload(data: unknown): string | null {
  try {
    const json = JSON.stringify(data);
    const bytes = new TextEncoder().encode(json);
    let binary = '';
    for (let i = 0; i < bytes.length; i += 1) {
      binary += String.fromCharCode(bytes[i]);
    }
    const encoded = btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    return encoded.length <= 12000 ? encoded : null;
  } catch {
    return null;
  }
}

export function decodeSkillMapExportPayload(raw: string | null): SkillMapExportPayload | null {
  if (!raw) return null;
  try {
    const padded = raw.replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (padded.length % 4)) % 4;
    const binary = atob(padded + '='.repeat(padLen));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    const decoded = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(decoded) as Partial<SkillMapExportPayload>;
    if (!parsed || typeof parsed !== 'object' || !parsed.readiness) {
      return null;
    }
    return {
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
    };
  } catch {
    return null;
  }
}

function buildBridgeDeepLink(
  mode: 'learn' | 'roadmap' | 'sync',
  skills: string[] = [],
  role: string = '',
  options: SkillMapLinkOptions = {}
): string {
  const base = getSkillMapBaseUrl();
  const hasContext =
    skills.length > 0 ||
    Boolean(role) ||
    Boolean(options.knownSkills?.length) ||
    Boolean(options.profile) ||
    Boolean(options.resume);

  if (!hasContext) {
    if (mode === 'learn') return `${base}/learning`;
    if (mode === 'roadmap') return `${base}/skill-map`;
    return `${base}/bridge`;
  }

  const params = new URLSearchParams();
  params.set('source', 'resumeforge');
  params.set('v', BRIDGE_VERSION);
  params.set('mode', mode);
  if (skills.length > 0) params.set('skills', skills.join(','));
  if (role) params.set('role', role);
  if (options.company) params.set('company', options.company);
  if (typeof window !== 'undefined') {
    params.set('returnUrl', `${window.location.origin}/skillmap-bridge`);
  }

  const known =
    options.knownSkills ||
    (options.profile || options.resume
      ? collectSkillsFromWorkspace(options.profile, options.resume)
      : []);

  const payloadObj = buildResumeForgeExportPayload({
    missingSkills: skills,
    role,
    company: options.company,
    masterProfile: options.profile,
    resume: options.resume,
  });
  if (known.length > 0) payloadObj.known_skills = known.slice(0, 60);

  const encoded = encodeBridgePayload(payloadObj);
  if (encoded) {
    params.set('payload', encoded);
  }
  return `${base}/bridge?${params.toString()}`;
}

export const getSkillMapLearnUrl = (
  skills: string[] = [],
  role: string = '',
  options: SkillMapLinkOptions = {}
): string => buildBridgeDeepLink('learn', skills, role, options);

export const getSkillMapRoadmapUrl = (
  skills: string[] = [],
  role: string = '',
  options: SkillMapLinkOptions = {}
): string => buildBridgeDeepLink('roadmap', skills, role, options);

export const getSkillMapBridgeUrl = (
  skills: string[] = [],
  role: string = '',
  options: SkillMapLinkOptions = {}
): string => buildBridgeDeepLink('sync', skills, role, options);

export async function checkSkillMapConnection(
  overrideApiUrl?: string
): Promise<SkillMapBridgeStatus> {
  const apiUrl = overrideApiUrl ? normalizeBaseUrl(overrideApiUrl) : getSkillMapApiUrl();
  const started = performance.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);
  try {
    const resp = await fetch(`${apiUrl}/integrations/status`, {
      method: 'GET',
      signal: controller.signal,
    });
    const latencyMs = Math.round(performance.now() - started);
    if (!resp.ok) {
      return { online: false, latencyMs, error: `HTTP ${resp.status}` };
    }
    const data = await resp.json();
    return {
      online: data?.status === 'ok',
      latencyMs,
      bridgeVersion: data?.bridge_version,
      localDevAuthEnabled: Boolean(data?.local_dev_auth_enabled),
      catalog: data?.catalog,
    };
  } catch (err) {
    return {
      online: false,
      error: err instanceof Error ? err.message : 'Unreachable',
    };
  } finally {
    clearTimeout(timer);
  }
}

export function getSkillMapSyncSnapshot(): SkillMapSyncSnapshot | null {
  try {
    const raw = localStorage.getItem(SKILLMAP_SYNC_SNAPSHOT_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as SkillMapSyncSnapshot;
  } catch {
    return null;
  }
}

export function saveSkillMapSyncSnapshot(payload: SkillMapExportPayload): SkillMapSyncSnapshot {
  const snap: SkillMapSyncSnapshot = {
    syncedAt: new Date().toISOString(),
    overallReadiness: payload.readiness.overall_readiness,
    evidenceConfidence: payload.readiness.evidence_confidence,
    targetCareerTitle: payload.target_career?.title || payload.readiness.career_title,
    verifiedSkillCount: payload.verified_skills.length,
    completedProjectCount: payload.completed_projects.length,
    remainingGaps: payload.skill_gaps.map((g) => g.skill_name),
  };
  try {
    localStorage.setItem(SKILLMAP_SYNC_SNAPSHOT_KEY, JSON.stringify(snap));
  } catch {
    // ignore storage errors
  }
  return snap;
}
