import React, { useState } from 'react';
import {
  Briefcase,
  Compass,
  FileCheck2,
  GraduationCap,
  Info,
  Loader2,
  Sparkles,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { AiFormattedAnswer } from './AiFormattedAnswer';

type CareerTab = 'roadmaps' | 'colleges' | 'exams' | 'portfolio';

interface CareerPathCard {
  id: string;
  title: string;
  field: string;
  coreSkills: string[];
  typicalDegreeOrPath: string;
  portfolioIdeas: string[];
  entranceExamples: string;
}

const CAREER_PATHS: CareerPathCard[] = [
  {
    id: 'ai-ml',
    title: 'Machine Learning & AI Engineer',
    field: 'Computer Science & Data',
    coreSkills: ['Python', 'Linear Algebra', 'PyTorch / ML', 'Data Engineering', 'Model Evaluation'],
    typicalDegreeOrPath: 'B.S./B.Tech in Computer Science, Data Science, or strong open-source portfolio',
    portfolioIdeas: ['End-to-end RAG study tool', 'Reproducible benchmark notebook', 'Edge vision demo'],
    entranceExamples: 'SAT/ACT, JEE, GATE, GRE (varies by country and institution)',
  },
  {
    id: 'robotics',
    title: 'Robotics & Embedded Systems Engineer',
    field: 'Engineering & Hardware',
    coreSkills: ['C/C++', 'ROS2', 'Control Theory', 'CAD / PCB Design', 'Sensors & Actuators'],
    typicalDegreeOrPath: 'Mechanical, Electrical, Mechatronics, or Robotics Engineering',
    portfolioIdeas: ['Autonomous line/obstacle rover', '3D-printed robotic gripper', 'Sensor telemetry dashboard'],
    entranceExamples: 'JEE, SAT/ACT, UK UCAS Engineering admissions, ETH/TU entrance paths',
  },
  {
    id: 'biotech',
    title: 'Biomedical & Computational Biology Researcher',
    field: 'Life Sciences & Healthcare',
    coreSkills: ['Molecular Biology', 'Biostatistics', 'Bioinformatics (Python/R)', 'Lab Ethics'],
    typicalDegreeOrPath: 'B.S. Biology / Biomedical Engineering + M.S./Ph.D. for research tracks',
    portfolioIdeas: ['Public genomic dataset analysis', 'Literature review with citations', 'Lab safety SOP'],
    entranceExamples: 'NEET / MCAT (clinical), GRE / CSIR-NET / university research fellowships',
  },
  {
    id: 'product-design',
    title: 'Product Designer & Founder',
    field: 'Design & Entrepreneurship',
    coreSkills: ['User Research', 'UI/UX Prototyping', 'Systems Thinking', 'Communication', 'Basic Frontend'],
    typicalDegreeOrPath: 'Interaction Design, HCI, Industrial Design, or portfolio-driven pathway',
    portfolioIdeas: ['3 real user-tested case studies', 'Accessible design system', 'Live student app prototype'],
    entranceExamples: 'UCEED / NID / Portfolio reviews (RISD, Parsons, global design schools)',
  },
];

export const CareerGuidanceView: React.FC = () => {
  const { data, apiFetch } = useWorkspace();
  const [activeTab, setActiveTab] = useState<CareerTab>('roadmaps');
  const [interestInput, setInterestInput] = useState(
    data?.profile.interests.join(', ') || 'AI, Physics, Entrepreneurship'
  );
  const [goalRegion, setGoalRegion] = useState(data?.profile.country || 'Global');
  const [aiGuidance, setAiGuidance] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleGenerateRoadmap = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!interestInput.trim()) return;
    setLoading(true);
    setError('');
    try {
      const prompt = `Provide an honest, structured student career guidance roadmap for interests: "${interestInput.trim()}" (Region: ${goalRegion}, Level: ${data?.profile.learningLevel ?? 'intermediate'}).
Include:
1. Top 3 realistic career pathways and what day-to-day work looks like
2. Required foundational skills & 6-month learning milestones
3. Education options & relevant entrance exams (mark any regional differences clearly)
4. Practical portfolio projects to stand out
5. Explicit Assumptions & Sources to verify officially (remind the student that outcomes are not guaranteed).`;
      const res = await apiFetch<{ text: string }>('/api/ai/omnigen', {
        method: 'POST',
        body: JSON.stringify({ prompt, aiName: 'OlymGate Career Advisor' }),
      });
      setAiGuidance(res.text || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate career roadmap.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-8 py-6 sm:py-8 space-y-6">
      <div>
        <p className="meta-label">Career Guidance Workspace</p>
        <h1 className="mt-1 galaxy-heading text-2xl sm:text-3xl">
          Career Pathways &amp; Education Explorer
        </h1>
        <p className="mt-1 text-sm text-[var(--og-muted)]">
          Explore realistic career options, compare degrees and entrance exams, and build a genuine skill portfolio.
        </p>
      </div>

      {/* Transparency & Non-Guarantee Banner (Section 9) */}
      <div className="galaxy-card p-4 flex items-start gap-3 border-amber-500/30">
        <Info className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
        <p className="text-xs text-[var(--og-text)] leading-relaxed">
          <strong className="text-[var(--og-text-strong)]">Informational Guidance Notice:</strong>{' '}
          Career roadmaps, exam summaries, and college comparisons are educational aids based on general industry patterns and your stated inputs. Admission, job placement, and compensation are never guaranteed—always verify deadlines and eligibility on official university or exam portals.
        </p>
      </div>

      {/* Personalized AI Roadmap Builder */}
      <form onSubmit={handleGenerateRoadmap} className="galaxy-card p-5 space-y-3.5">
        <h2 className="text-base font-semibold text-[var(--og-text-strong)]">
          Generate Personalized Career Roadmap
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <input
            type="text"
            value={interestInput}
            onChange={(e) => setInterestInput(e.target.value)}
            placeholder="Your interests & favorite subjects (e.g., Robotics, Biology, Product Design)"
            aria-label="Your career interests"
            className="galaxy-input sm:col-span-8"
          />
          <input
            type="text"
            value={goalRegion}
            onChange={(e) => setGoalRegion(e.target.value)}
            placeholder="Country / Region"
            aria-label="Target country or region"
            className="galaxy-input sm:col-span-4"
          />
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={loading || !interestInput.trim()}
            className="galaxy-btn-primary text-xs sm:text-sm"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            <span>{loading ? 'Analyzing Pathways...' : 'Generate Honest Roadmap'}</span>
          </button>
        </div>
        {error && <p className="text-xs text-rose-400">{error}</p>}
        {aiGuidance && (
          <div className="pt-3 border-t border-[var(--og-border)]">
            <AiFormattedAnswer content={aiGuidance} />
          </div>
        )}
      </form>

      {/* Focused Sub-Tabs */}
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Career guidance views">
        {(
          [
            { id: 'roadmaps', label: 'Career Roadmaps', icon: <Compass className="w-4 h-4" /> },
            { id: 'colleges', label: 'Education & Degrees', icon: <GraduationCap className="w-4 h-4" /> },
            { id: 'exams', label: 'Entrance Exams', icon: <FileCheck2 className="w-4 h-4" /> },
            { id: 'portfolio', label: 'Portfolio Advice', icon: <Briefcase className="w-4 h-4" /> },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-medium cursor-pointer transition-colors ${
              activeTab === tab.id
                ? 'bg-[var(--og-accent)] text-white'
                : 'bg-[var(--og-surface)] border border-[var(--og-border)] text-[var(--og-text)] hover:bg-[var(--og-surface-hover)]'
            }`}
          >
            {tab.icon}
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* Career Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {CAREER_PATHS.map((path) => (
          <article key={path.id} className="galaxy-card p-5 space-y-3">
            <div>
              <p className="meta-label">{path.field}</p>
              <h3 className="mt-1 text-base font-semibold text-[var(--og-text-strong)]">
                {path.title}
              </h3>
            </div>

            {activeTab === 'roadmaps' && (
              <div className="flex flex-wrap gap-1.5">
                {path.coreSkills.map((sk) => (
                  <span key={sk} className="galaxy-chip">
                    {sk}
                  </span>
                ))}
              </div>
            )}

            {activeTab === 'colleges' && (
              <p className="text-xs text-[var(--og-text)] leading-relaxed">
                <strong className="text-[var(--og-text-strong)]">Typical Education Pathway:</strong>{' '}
                {path.typicalDegreeOrPath}
              </p>
            )}

            {activeTab === 'exams' && (
              <p className="text-xs text-[var(--og-text)] leading-relaxed">
                <strong className="text-[var(--og-text-strong)]">Common Entrance Exams:</strong>{' '}
                {path.entranceExamples}
              </p>
            )}

            {activeTab === 'portfolio' && (
              <ul className="list-disc pl-4 space-y-1 text-xs text-[var(--og-text)]">
                {path.portfolioIdeas.map((idea) => (
                  <li key={idea}>{idea}</li>
                ))}
              </ul>
            )}
          </article>
        ))}
      </div>
    </div>
  );
};
