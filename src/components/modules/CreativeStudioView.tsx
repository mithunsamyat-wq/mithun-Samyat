import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Loader2,
  Palette,
  RotateCcw,
  Sparkles,
  Upload,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { OlymGateLogo } from '../OlymGateLogo';
import type { AgeGroupTier } from '../../utils/ecosystemRules';

const PUBLIC_ROLES = [
  { value: 'student', label: 'Student' },
  { value: 'general_user', label: 'General User' },
  { value: 'mentor', label: 'Mentor' },
  { value: 'expert', label: 'Expert' },
  { value: 'skill_provider', label: 'Skill Provider' },
  { value: 'seller', label: 'Educational Seller' },
  { value: 'service_provider', label: 'Service Provider' },
  { value: 'delivery_partner', label: 'Delivery Partner' },
  { value: 'organisation', label: 'Organisation' },
];

const THEMES = [
  { id: 'galaxy-vision', label: 'Galaxy Vision Obsidian (Default)', swatch: '#010103' },
  { id: 'deep-nebula', label: 'Deep Nebula Violet', swatch: '#0b061d' },
  { id: 'void-indigo', label: 'Void Indigo Orbit', swatch: '#060b1d' },
];

export const CreativeStudioView: React.FC = () => {
  const { data, apiFetch, refreshWorkspace } = useWorkspace();

  const [fullName, setFullName] = useState('');
  const [country, setCountry] = useState('');
  const [ageInput, setAgeInput] = useState('');
  const [qualifications, setQualifications] = useState('');
  const [role, setRole] = useState('student');
  const [ageTier, setAgeTier] = useState<AgeGroupTier>('adult_18_plus');
  const [guardianEmail, setGuardianEmail] = useState('');
  const [learningLevel, setLearningLevel] = useState<'beginner' | 'intermediate' | 'advanced'>(
    'intermediate'
  );
  const [bio, setBio] = useState('');
  const [interests, setInterests] = useState('');
  const [teach, setTeach] = useState('');
  const [learn, setLearn] = useState('');
  const [themePreset, setThemePreset] = useState('galaxy-vision');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const [creativeType, setCreativeType] = useState<'poster' | 'presentation' | 'banner'>('poster');
  const [creativeTopic, setCreativeTopic] = useState('');
  const [creativeOutput, setCreativeOutput] = useState('');
  const [generating, setGenerating] = useState(false);

  useEffect(() => {
    if (!data?.profile) return;
    const p = data.profile;
    setFullName(p.fullName);
    setCountry(p.country);
    setAgeInput(p.age ? String(p.age) : '');
    setQualifications(p.qualifications || '');
    setRole(p.role);
    setAgeTier(p.ageTier);
    setGuardianEmail(p.guardianEmail ?? '');
    setLearningLevel(p.learningLevel);
    setBio(p.aboutDetails || p.bio);
    setInterests(p.interests.join(', '));
    setTeach(p.skillsToTeach.join(', '));
    setLearn(p.skillsToLearn.join(', '));
    const validPreset = THEMES.some((t) => t.id === p.themePreset)
      ? p.themePreset
      : 'galaxy-vision';
    setThemePreset(validPreset);
  }, [data?.profile]);

  if (!data) return null;

  const parseCsv = (raw: string) =>
    raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      await apiFetch('/api/profile', {
        method: 'PUT',
        body: JSON.stringify({
          fullName,
          country,
          ...(ageInput.trim() ? { age: Number(ageInput) } : {}),
          qualifications,
          role,
          ageTier,
          guardianEmail: guardianEmail.trim() || null,
          learningLevel,
          bio,
          aboutDetails: bio,
          interests: parseCsv(interests),
          skillsToTeach: parseCsv(teach),
          skillsToLearn: parseCsv(learn),
          themePreset,
        }),
      });
      setFeedback({ type: 'success', text: 'Profile and workspace settings saved.' });
      await refreshWorkspace();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to save profile.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleImageUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    field: 'customLogoUrl' | 'dashboardBgUrl'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_200_000) {
      setFeedback({ type: 'error', text: 'Please select an image smaller than 1.2 MB.' });
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result !== 'string') return;
      try {
        await apiFetch('/api/profile', {
          method: 'PUT',
          body: JSON.stringify({ [field]: reader.result }),
        });
        setFeedback({ type: 'success', text: 'Brand identity asset uploaded and applied.' });
        await refreshWorkspace();
      } catch (err) {
        setFeedback({
          type: 'error',
          text: err instanceof Error ? err.message : 'Asset upload failed.',
        });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleResetAsset = async (field: 'customLogoUrl' | 'dashboardBgUrl') => {
    await apiFetch('/api/profile', {
      method: 'PUT',
      body: JSON.stringify({ [field]: null }),
    });
    setFeedback({ type: 'success', text: 'Restored default OlymGate visual asset.' });
    await refreshWorkspace();
  };

  const handleGenerateCreative = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!creativeTopic.trim()) return;
    setGenerating(true);
    try {
      const res = await apiFetch<{ text: string }>('/api/ai/chat', {
        method: 'POST',
        body: JSON.stringify({
          mode: 'creative',
          learningLevel,
          prompt: `Create a structured ${creativeType} design outline for "${creativeTopic.trim()}" using OlymGate Galaxy Vision obsidian (#010103), starlight white (#f0f0ff), and nebula violet (#9d8df1) typography. Include headline hierarchy, section layout, and visual cues.`,
        }),
      });
      setCreativeOutput(res.text);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Design assistant error.',
      });
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="border-b border-[#9d8df1]/25 pb-6">
        <p className="meta-label">Editable Brand Identity &amp; Profile</p>
        <h1 className="mt-3 galaxy-heading text-4xl sm:text-5xl">Creative Studio &amp; Identity</h1>
        <p className="mt-2.5 text-sm font-light text-[#f0f0ff]/75 max-w-2xl">
          Upload custom logos and dashboard backgrounds, switch cosmic themes, update your profile
          and youth safety controls, or generate AI poster and presentation blueprints.
        </p>
      </div>

      {feedback && (
        <div
          role="status"
          className={`border p-4 text-sm flex items-center gap-2 ${
            feedback.type === 'success'
              ? 'border-emerald-400/50 bg-emerald-950/50 text-emerald-200'
              : 'border-rose-400/50 bg-rose-950/50 text-rose-200'
          }`}
        >
          {feedback.type === 'success' && <CheckCircle2 className="w-4 h-4 shrink-0" />}
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Editable Brand Identity & Theme Studio */}
        <section className="lg:col-span-5 galactic-card p-6 space-y-6 h-fit">
          <h2 className="font-display text-2xl font-bold text-white flex items-center gap-2">
            <Palette className="w-4 h-4 text-[#9d8df1]" />
            <span>Brand Identity &amp; Theme</span>
          </h2>

          <div className="bg-[#050510] border border-[#9d8df1]/30 p-6 flex justify-center">
            <OlymGateLogo
              size="lg"
              showWordmark
              showPoweredBy
              customLogoUrl={data.profile.customLogoUrl}
              stacked
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="cursor-pointer border border-dashed border-[#9d8df1]/45 hover:border-[#9d8df1] bg-white/[0.04] p-4 flex flex-col items-center text-center gap-1.5 transition-colors">
              <Upload className="w-4 h-4 text-[#9d8df1]" />
              <span className="text-xs font-semibold text-white">Upload Custom Logo</span>
              <span className="text-[11px] text-[#f0f0ff]/60">PNG, SVG, JPG</span>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => handleImageUpload(e, 'customLogoUrl')}
                className="sr-only"
              />
            </label>

            <label className="cursor-pointer border border-dashed border-[#9d8df1]/45 hover:border-[#9d8df1] bg-white/[0.04] p-4 flex flex-col items-center text-center gap-1.5 transition-colors">
              <Upload className="w-4 h-4 text-white" />
              <span className="text-xs font-semibold text-white">Upload Background</span>
              <span className="text-[11px] text-[#f0f0ff]/60">Workspace backdrop</span>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => handleImageUpload(e, 'dashboardBgUrl')}
                className="sr-only"
              />
            </label>
          </div>

          <div className="flex flex-wrap gap-3 text-xs">
            {data.profile.customLogoUrl && (
              <button
                type="button"
                onClick={() => handleResetAsset('customLogoUrl')}
                className="inline-flex items-center gap-1 text-[#f0f0ff]/75 hover:text-[#9d8df1]"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Restore OG Logo</span>
              </button>
            )}
            {data.profile.dashboardBgUrl && (
              <button
                type="button"
                onClick={() => handleResetAsset('dashboardBgUrl')}
                className="inline-flex items-center gap-1 text-[#f0f0ff]/75 hover:text-[#9d8df1]"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Clear Background</span>
              </button>
            )}
          </div>

          <div className="space-y-2 border-t border-[#9d8df1]/25 pt-4">
            <p className="meta-label">Cosmic Surface Preset</p>
            <div className="space-y-2">
              {THEMES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={async () => {
                    setThemePreset(t.id);
                    await apiFetch('/api/profile', {
                      method: 'PUT',
                      body: JSON.stringify({ themePreset: t.id }),
                    });
                    await refreshWorkspace();
                  }}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 border text-xs font-medium transition-colors ${
                    themePreset === t.id
                      ? 'border-[#9d8df1] bg-[#9d8df1]/15 text-white'
                      : 'border-[#9d8df1]/25 bg-white/[0.03] text-[#f0f0ff]/75 hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <span
                      className="w-3.5 h-3.5 border border-[#9d8df1]/50"
                      style={{ backgroundColor: t.swatch }}
                    />
                    <span>{t.label}</span>
                  </span>
                  {themePreset === t.id && (
                    <span className="font-mono text-[10px] uppercase text-[#9d8df1]">Active</span>
                  )}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Profile, Role & Youth Safeguards Editor + AI Design Assistant */}
        <div className="lg:col-span-7 space-y-7">
          <form onSubmit={handleSaveProfile} className="galactic-card p-6 space-y-5">
            <h2 className="font-display text-2xl font-bold text-white">
              Account Profile, Role &amp; Safety Settings
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div>
                <label htmlFor="prof-name" className="block meta-label mb-1">
                  Full Name
                </label>
                <input
                  id="prof-name"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-3 py-2 bg-[#0d0d20] border border-[#9d8df1]/40 text-sm text-white"
                />
              </div>
              <div>
                <label htmlFor="prof-country" className="block meta-label mb-1">
                  Country / Region
                </label>
                <input
                  id="prof-country"
                  type="text"
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  className="w-full px-3 py-2 bg-[#0d0d20] border border-[#9d8df1]/40 text-sm text-white"
                />
              </div>
              <div>
                <label htmlFor="prof-age-num" className="block meta-label mb-1">
                  Age
                </label>
                <input
                  id="prof-age-num"
                  type="number"
                  min={8}
                  max={110}
                  value={ageInput}
                  onChange={(e) => setAgeInput(e.target.value)}
                  placeholder="e.g., 21"
                  className="w-full px-3 py-2 bg-[#0d0d20] border border-[#9d8df1]/40 text-sm text-white"
                />
              </div>
              <div>
                <label htmlFor="prof-qualifications" className="block meta-label mb-1">
                  Qualifications
                </label>
                <input
                  id="prof-qualifications"
                  type="text"
                  value={qualifications}
                  onChange={(e) => setQualifications(e.target.value)}
                  placeholder="e.g., B.Tech Computer Science"
                  className="w-full px-3 py-2 bg-[#0d0d20] border border-[#9d8df1]/40 text-sm text-white"
                />
              </div>
              <div>
                <label htmlFor="prof-role" className="block meta-label mb-1">
                  Account Type
                </label>
                <select
                  id="prof-role"
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  className="w-full px-3 py-2 bg-[#0d0d20] border border-[#9d8df1]/40 text-sm text-white"
                >
                  {PUBLIC_ROLES.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                  {data.isAdmin && <option value="admin">Administrator</option>}
                </select>
              </div>
              <div>
                <label htmlFor="prof-age" className="block meta-label mb-1">
                  Age Group Safeguard Tier
                </label>
                <select
                  id="prof-age"
                  value={ageTier}
                  onChange={(e) => setAgeTier(e.target.value as AgeGroupTier)}
                  className="w-full px-3 py-2 bg-[#0d0d20] border border-[#9d8df1]/40 text-sm text-white"
                >
                  <option value="adult_18_plus">18+ Adult</option>
                  <option value="minor_13_to_17">13–17 Youth (Guardian Consent)</option>
                  <option value="minor_under_13">Under 13 (Guardian Required)</option>
                </select>
              </div>
            </div>

            {ageTier !== 'adult_18_plus' && (
              <div>
                <label htmlFor="prof-guardian" className="block meta-label mb-1">
                  Parent / Guardian Email (Required for Minor Accounts)
                </label>
                <input
                  id="prof-guardian"
                  type="email"
                  required
                  value={guardianEmail}
                  onChange={(e) => setGuardianEmail(e.target.value)}
                  placeholder="guardian@example.org"
                  className="w-full px-3 py-2 bg-[#0d0d20] border border-[#9d8df1] text-sm text-white"
                />
              </div>
            )}

            <div>
              <label htmlFor="prof-bio" className="block meta-label mb-1">
                Bio &amp; Ambitions
              </label>
              <textarea
                id="prof-bio"
                rows={2}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                className="w-full p-3 bg-[#0d0d20] border border-[#9d8df1]/40 text-sm text-white"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="prof-interests" className="block meta-label mb-1">
                  Interests (comma list)
                </label>
                <input
                  id="prof-interests"
                  type="text"
                  value={interests}
                  onChange={(e) => setInterests(e.target.value)}
                  className="w-full px-2.5 py-2 bg-[#0d0d20] border border-[#9d8df1]/40 text-xs text-white"
                />
              </div>
              <div>
                <label htmlFor="prof-teach" className="block meta-label mb-1">
                  Skills I Can Teach
                </label>
                <input
                  id="prof-teach"
                  type="text"
                  value={teach}
                  onChange={(e) => setTeach(e.target.value)}
                  className="w-full px-2.5 py-2 bg-[#0d0d20] border border-[#9d8df1]/40 text-xs text-white"
                />
              </div>
              <div>
                <label htmlFor="prof-learn" className="block meta-label mb-1">
                  Skills I Want to Learn
                </label>
                <input
                  id="prof-learn"
                  type="text"
                  value={learn}
                  onChange={(e) => setLearn(e.target.value)}
                  className="w-full px-2.5 py-2 bg-[#0d0d20] border border-[#9d8df1]/40 text-xs text-white"
                />
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={saving}
                className="btn-orbit-solid inline-flex items-center gap-2 px-6 py-2.5 text-xs"
              >
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Save Profile Settings</span>
              </button>
            </div>
          </form>

          {/* AI Poster & Presentation Blueprint Studio */}
          <form onSubmit={handleGenerateCreative} className="galactic-card p-6 space-y-4">
            <h2 className="font-display text-2xl font-bold text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#9d8df1]" />
              <span>AI Poster, Banner &amp; Presentation Designer</span>
            </h2>
            <div className="flex flex-wrap gap-2">
              {(['poster', 'presentation', 'banner'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setCreativeType(t)}
                  className={`px-3.5 py-1.5 text-xs capitalize ${
                    creativeType === t ? 'btn-orbit-solid' : 'btn-orbit border-[#9d8df1]/40'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
            <div className="flex items-end gap-3">
              <label htmlFor="creative-topic" className="sr-only">
                Design topic
              </label>
              <input
                id="creative-topic"
                type="text"
                value={creativeTopic}
                onChange={(e) => setCreativeTopic(e.target.value)}
                placeholder="e.g., Robotics Symposium Poster or Solar Telemetry Pitch Deck"
                className="flex-1 px-3 py-2 bg-[#0d0d20] border border-[#9d8df1]/40 text-sm text-white placeholder:text-[#f0f0ff]/40"
              />
              <button
                type="submit"
                disabled={generating}
                className="btn-orbit-solid px-5 py-2 text-xs whitespace-nowrap"
              >
                {generating ? 'Designing...' : 'Generate Brief'}
              </button>
            </div>
            {creativeOutput && (
              <div className="notice-pane p-4 text-xs text-[#f0f0ff]/90 leading-relaxed whitespace-pre-wrap">
                {creativeOutput}
              </div>
            )}
          </form>
        </div>
      </div>
    </div>
  );
};
