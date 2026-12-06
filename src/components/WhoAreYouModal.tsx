import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  CheckCircle2,
  Loader2,
  Plus,
  ShieldAlert,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';
import { Nature3DBackground } from './Nature3DBackground';
import { useWorkspace } from '../context/WorkspaceContext';
import type { UserProfile } from '../types/olymgate';
import {
  deriveAgeTierFromAge,
  requiresGuardianConsent,
  validateWhoAreYouPayload,
} from '../utils/ecosystemRules';

interface WhoAreYouModalProps {
  profile: UserProfile;
  onCompleted: () => void;
  onCancel?: () => void;
}

const QUALIFICATION_PRESETS = [
  'High School Student',
  'Undergraduate (B.Tech / B.Sc / B.A)',
  'Graduate (M.Sc / M.Tech / MBA)',
  'Self-Taught Developer & Builder',
  'Researcher / PhD Candidate',
  'Working Professional',
];

const SKILL_SUGGESTIONS = [
  'Python',
  'TypeScript',
  'AI & Prompt Engineering',
  'Graphic Design',
  'Public Speaking',
  'Data Science',
  'Robotics',
  'Video Editing',
  'Mathematics',
  'Writing',
];

const ROLE_OPTIONS = [
  { value: 'student', label: 'Student / Learner' },
  { value: 'general_user', label: 'Explorer / General Member' },
  { value: 'skill_provider', label: 'Skill Exchanger / Builder' },
  { value: 'mentor', label: 'Mentor / Advisor' },
  { value: 'expert', label: 'Domain Expert / Researcher' },
  { value: 'organisation', label: 'Organisation / Educator' },
];

export const WhoAreYouModal: React.FC<WhoAreYouModalProps> = ({
  profile,
  onCompleted,
  onCancel,
}) => {
  const { apiFetch, refreshWorkspace } = useWorkspace();

  const initialName =
    profile.fullName && !profile.fullName.startsWith('Member ') ? profile.fullName : '';

  const [fullName, setFullName] = useState(initialName);
  const [ageInput, setAgeInput] = useState(profile.age ? String(profile.age) : '');
  const [qualifications, setQualifications] = useState(profile.qualifications || '');
  const [role, setRole] = useState(profile.role || 'student');
  const [country, setCountry] = useState(profile.country || 'Global');
  const [guardianEmail, setGuardianEmail] = useState(profile.guardianEmail || '');
  const [skillsToTeach, setSkillsToTeach] = useState<string[]>(profile.skillsToTeach || []);
  const [skillsToLearn, setSkillsToLearn] = useState<string[]>(profile.skillsToLearn || []);
  const [teachDraft, setTeachDraft] = useState('');
  const [learnDraft, setLearnDraft] = useState('');
  const [aboutDetails, setAboutDetails] = useState(profile.aboutDetails || profile.bio || '');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const parsedAge = useMemo(() => {
    const n = Number(ageInput);
    return Number.isInteger(n) && n >= 8 && n <= 110 ? n : null;
  }, [ageInput]);

  const computedAgeTier = parsedAge ? deriveAgeTierFromAge(parsedAge) : 'adult_18_plus';
  const needsGuardian = parsedAge !== null && requiresGuardianConsent(computedAgeTier);

  const addSkill = (
    value: string,
    list: string[],
    setList: React.Dispatch<React.SetStateAction<string[]>>,
    clearInput?: () => void
  ) => {
    const clean = value.trim();
    if (!clean) return;
    if (!list.some((item) => item.toLowerCase() === clean.toLowerCase()) && list.length < 12) {
      setList([...list, clean]);
    }
    clearInput?.();
  };

  const removeSkill = (
    value: string,
    list: string[],
    setList: React.Dispatch<React.SetStateAction<string[]>>
  ) => {
    setList(list.filter((item) => item !== value));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const pendingTeach = teachDraft.trim()
      ? Array.from(new Set([...skillsToTeach, teachDraft.trim()]))
      : skillsToTeach;
    const pendingLearn = learnDraft.trim()
      ? Array.from(new Set([...skillsToLearn, learnDraft.trim()]))
      : skillsToLearn;

    const ageNum = Number(ageInput);
    const validation = validateWhoAreYouPayload({
      fullName,
      age: ageNum,
      qualifications,
      skillsToTeach: pendingTeach,
      skillsToLearn: pendingLearn,
      aboutDetails,
      guardianEmail: needsGuardian ? guardianEmail : null,
    });

    if (!validation.valid) {
      setFormError(validation.error || 'Please complete all required details.');
      return;
    }

    setSaving(true);
    try {
      await apiFetch('/api/profile', {
        method: 'PUT',
        body: JSON.stringify({
          fullName: fullName.trim(),
          age: ageNum,
          ageTier: validation.ageTier,
          guardianEmail: needsGuardian ? guardianEmail.trim() : null,
          guardianConsentVerified: !needsGuardian ? true : Boolean(guardianEmail.trim()),
          qualifications: qualifications.trim(),
          role,
          country: country.trim() || 'Global',
          skillsToTeach: pendingTeach,
          skillsToLearn: pendingLearn,
          aboutDetails: aboutDetails.trim(),
          bio: aboutDetails.trim().slice(0, 500),
          onboardingCompleted: true,
        }),
      });
      await refreshWorkspace();
      onCompleted();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save your profile right now.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="relative min-h-screen text-[#f5f7f2] flex flex-col overflow-x-hidden">
      <Nature3DBackground />

      <div className="relative z-10 flex-1 flex items-center justify-center px-4 sm:px-6 py-8 sm:py-12">
        <div className="w-full max-w-3xl bg-[#071319]/92 border border-emerald-200/25 shadow-[0_24px_80px_rgba(0,0,0,0.65)] p-6 sm:p-9">
          {/* Header */}
          <div className="flex items-start justify-between gap-4 pb-6 border-b border-white/12">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-amber-300 flex items-center gap-2">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Welcome to OlymGate · Personal Identity Setup</span>
              </p>
              <h1 className="mt-2 font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
                Who Are You?
              </h1>
              <p className="mt-1.5 text-sm text-emerald-50/75 max-w-xl">
                Tell OlymGate about your name, age, skills, qualifications, and ambitions so your AI
                Home Agent, skill matches, mentors, and opportunities fit you from day one.
              </p>
            </div>
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                aria-label="Close profile setup"
                className="p-2 text-white/60 hover:text-white border border-white/15"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Signed-in identity confirmation strip */}
          <div className="mt-5 px-4 py-2.5 bg-emerald-950/70 border border-emerald-300/25 flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-emerald-100/85">
            <span className="inline-flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>
                Signed in as{' '}
                <strong className="text-white">
                  {profile.phoneNumber ? profile.phoneNumber : profile.email}
                </strong>
              </span>
            </span>
            <span className="text-amber-300 uppercase tracking-[0.12em]">Step 2 of 2</span>
          </div>

          <form onSubmit={handleSubmit} className="mt-6 space-y-6">
            {/* Row 1: Name, Age, Country */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
              <div className="sm:col-span-6">
                <label
                  htmlFor="who-full-name"
                  className="block font-mono text-[11px] uppercase tracking-[0.14em] text-emerald-100/80 mb-1.5"
                >
                  Full Name *
                </label>
                <input
                  id="who-full-name"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g., Priya Nair"
                  className="w-full px-3.5 py-2.5 bg-[#0c1d26] border border-white/20 text-white placeholder:text-white/40 text-sm focus:outline-none focus:border-amber-300"
                />
              </div>

              <div className="sm:col-span-3">
                <label
                  htmlFor="who-age"
                  className="block font-mono text-[11px] uppercase tracking-[0.14em] text-emerald-100/80 mb-1.5"
                >
                  Age *
                </label>
                <input
                  id="who-age"
                  type="number"
                  min={8}
                  max={110}
                  required
                  value={ageInput}
                  onChange={(e) => setAgeInput(e.target.value)}
                  placeholder="e.g., 20"
                  className="w-full px-3.5 py-2.5 bg-[#0c1d26] border border-white/20 text-white placeholder:text-white/40 text-sm focus:outline-none focus:border-amber-300"
                />
              </div>

              <div className="sm:col-span-3">
                <label
                  htmlFor="who-country"
                  className="block font-mono text-[11px] uppercase tracking-[0.14em] text-emerald-100/80 mb-1.5"
                >
                  Country
                </label>
                <input
                  id="who-country"
                  type="text"
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  placeholder="e.g., India"
                  className="w-full px-3.5 py-2.5 bg-[#0c1d26] border border-white/20 text-white placeholder:text-white/40 text-sm focus:outline-none focus:border-amber-300"
                />
              </div>
            </div>

            {/* Youth Safety Guardian Email when age < 18 */}
            {needsGuardian && (
              <div className="p-4 bg-amber-950/60 border border-amber-300/40 space-y-2.5">
                <div className="flex items-center gap-2 text-amber-200 text-xs font-mono uppercase tracking-[0.12em]">
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  <span>Youth Safety Protection Active (Under 18)</span>
                </div>
                <p className="text-xs text-amber-100/80">
                  OlymGate automatically blocks unrestricted adult-to-minor direct messages and
                  records a parent/guardian contact email for youth learners.
                </p>
                <input
                  id="who-guardian-email"
                  type="email"
                  required
                  value={guardianEmail}
                  onChange={(e) => setGuardianEmail(e.target.value)}
                  placeholder="Parent or guardian email (e.g., parent@gmail.com)"
                  className="w-full px-3.5 py-2 bg-[#0b1820] border border-amber-300/45 text-white placeholder:text-white/45 text-sm focus:outline-none focus:border-amber-200"
                />
              </div>
            )}

            {/* Row 2: Qualifications & Role */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
              <div className="sm:col-span-7">
                <label
                  htmlFor="who-qualifications"
                  className="block font-mono text-[11px] uppercase tracking-[0.14em] text-emerald-100/80 mb-1.5"
                >
                  Qualifications &amp; Education *
                </label>
                <input
                  id="who-qualifications"
                  type="text"
                  required
                  value={qualifications}
                  onChange={(e) => setQualifications(e.target.value)}
                  placeholder="e.g., B.Tech Computer Science, Final Year"
                  className="w-full px-3.5 py-2.5 bg-[#0c1d26] border border-white/20 text-white placeholder:text-white/40 text-sm focus:outline-none focus:border-amber-300"
                />
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {QUALIFICATION_PRESETS.slice(0, 4).map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setQualifications(preset)}
                      className="px-2 py-0.5 text-[11px] font-mono border border-white/15 bg-white/5 text-emerald-50/80 hover:border-amber-300 hover:text-amber-200 transition-colors"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <div className="sm:col-span-5">
                <label
                  htmlFor="who-role"
                  className="block font-mono text-[11px] uppercase tracking-[0.14em] text-emerald-100/80 mb-1.5"
                >
                  Your Role on OlymGate
                </label>
                <select
                  id="who-role"
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-[#0c1d26] border border-white/20 text-white text-sm focus:outline-none focus:border-amber-300"
                >
                  {ROLE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value} className="bg-[#0c1d26] text-white">
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Row 3: Skills You Have & Skills You Want to Learn */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div>
                <label
                  htmlFor="who-skill-teach"
                  className="block font-mono text-[11px] uppercase tracking-[0.14em] text-emerald-100/80 mb-1.5"
                >
                  Your Skills (Can Use / Share) *
                </label>
                <div className="flex gap-2">
                  <input
                    id="who-skill-teach"
                    type="text"
                    value={teachDraft}
                    onChange={(e) => setTeachDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addSkill(teachDraft, skillsToTeach, setSkillsToTeach, () => setTeachDraft(''));
                      }
                    }}
                    placeholder="Add skill (e.g., Python)"
                    className="flex-1 min-w-0 px-3 py-2 bg-[#0c1d26] border border-white/20 text-white placeholder:text-white/40 text-sm focus:outline-none focus:border-amber-300"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      addSkill(teachDraft, skillsToTeach, setSkillsToTeach, () => setTeachDraft(''))
                    }
                    className="px-3 py-2 bg-emerald-500/20 border border-emerald-300/40 text-emerald-100 hover:bg-emerald-500/35 inline-flex items-center gap-1 text-xs font-mono uppercase"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add
                  </button>
                </div>
                {skillsToTeach.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {skillsToTeach.map((skill) => (
                      <span
                        key={skill}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-emerald-500/20 border border-emerald-300/45 text-xs text-emerald-100"
                      >
                        {skill}
                        <button
                          type="button"
                          onClick={() => removeSkill(skill, skillsToTeach, setSkillsToTeach)}
                          aria-label={`Remove ${skill}`}
                          className="text-emerald-200/70 hover:text-white"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {SKILL_SUGGESTIONS.slice(0, 5).map((s) => (
                    <button
                      key={`t-${s}`}
                      type="button"
                      onClick={() => addSkill(s, skillsToTeach, setSkillsToTeach)}
                      className="px-2 py-0.5 text-[11px] font-mono border border-white/12 text-white/65 hover:border-emerald-300 hover:text-emerald-200"
                    >
                      + {s}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label
                  htmlFor="who-skill-learn"
                  className="block font-mono text-[11px] uppercase tracking-[0.14em] text-emerald-100/80 mb-1.5"
                >
                  Skills You Want to Learn
                </label>
                <div className="flex gap-2">
                  <input
                    id="who-skill-learn"
                    type="text"
                    value={learnDraft}
                    onChange={(e) => setLearnDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addSkill(learnDraft, skillsToLearn, setSkillsToLearn, () => setLearnDraft(''));
                      }
                    }}
                    placeholder="Add skill (e.g., Graphic Design)"
                    className="flex-1 min-w-0 px-3 py-2 bg-[#0c1d26] border border-white/20 text-white placeholder:text-white/40 text-sm focus:outline-none focus:border-amber-300"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      addSkill(learnDraft, skillsToLearn, setSkillsToLearn, () => setLearnDraft(''))
                    }
                    className="px-3 py-2 bg-amber-400/20 border border-amber-300/45 text-amber-100 hover:bg-amber-400/35 inline-flex items-center gap-1 text-xs font-mono uppercase"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add
                  </button>
                </div>
                {skillsToLearn.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {skillsToLearn.map((skill) => (
                      <span
                        key={skill}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-amber-400/20 border border-amber-300/45 text-xs text-amber-100"
                      >
                        {skill}
                        <button
                          type="button"
                          onClick={() => removeSkill(skill, skillsToLearn, setSkillsToLearn)}
                          aria-label={`Remove ${skill}`}
                          className="text-amber-200/70 hover:text-white"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {SKILL_SUGGESTIONS.slice(5).map((s) => (
                    <button
                      key={`l-${s}`}
                      type="button"
                      onClick={() => addSkill(s, skillsToLearn, setSkillsToLearn)}
                      className="px-2 py-0.5 text-[11px] font-mono border border-white/12 text-white/65 hover:border-amber-300 hover:text-amber-200"
                    >
                      + {s}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Row 4: About You */}
            <div>
              <label
                htmlFor="who-about"
                className="block font-mono text-[11px] uppercase tracking-[0.14em] text-emerald-100/80 mb-1.5"
              >
                About You &amp; Your Ambitions *
              </label>
              <textarea
                id="who-about"
                rows={3}
                required
                value={aboutDetails}
                onChange={(e) => setAboutDetails(e.target.value)}
                placeholder="Share a little about who you are, what projects excite you, and what you want to learn or build on OlymGate..."
                className="w-full px-3.5 py-2.5 bg-[#0c1d26] border border-white/20 text-white placeholder:text-white/40 text-sm focus:outline-none focus:border-amber-300 resize-none"
              />
            </div>

            {formError && (
              <div className="px-4 py-3 bg-rose-950/75 border border-rose-400/50 text-xs font-mono text-rose-200">
                {formError}
              </div>
            )}

            <div className="pt-2 flex flex-wrap items-center justify-between gap-4 border-t border-white/12">
              <span className="inline-flex items-center gap-2 text-xs font-mono text-emerald-100/70">
                <Award className="w-4 h-4 text-amber-300" />
                <span>Saved securely to your OlymGate Passport</span>
              </span>

              <button
                type="submit"
                disabled={saving}
                className="px-6 py-3 bg-amber-400 hover:bg-amber-300 text-[#071319] font-mono text-xs font-bold uppercase tracking-[0.14em] inline-flex items-center gap-2 transition-colors disabled:opacity-60"
              >
                {saving ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Saving Profile...</span>
                  </>
                ) : (
                  <>
                    <UserCheck className="w-4 h-4" />
                    <span>Save &amp; Enter OlymGate</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
