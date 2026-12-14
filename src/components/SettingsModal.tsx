import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Brain,
  Check,
  Copy,
  Database,
  Download,
  Link2,
  Loader2,
  LogOut,
  Moon,
  Palette,
  Phone,
  Plus,
  RotateCcw,
  Sliders,
  Sun,
  Trash2,
  User,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import {
  ACCENT_PRESETS,
  DEFAULT_AI_PREFERENCES,
  hexToSoftBg,
  normalizeHexColor,
  normalizePhoneNumber,
  OLYMGATE_ATTRIBUTION,
  OLYMGATE_BRAND_NAME,
  OLYMGATE_LOGO_URL,
  sanitizeAiName,
  type AppearanceMode,
  type ChatThreadSummary,
  type PersonalAiPreferences,
  type SavedContact,
} from '../utils/olymgateAiConfig';
import { OmnarisLogo } from './OmnarisLogo';
import type { AmbientGlowMode } from './AmbientRgbAuraFrame';
import {
  getYouthCompanionVoice,
  resolveCanonicalVoiceId,
  savePersistedVoiceIdentity,
} from '../utils/liveVoiceIdentity';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  prefs: PersonalAiPreferences;
  glowMode?: AmbientGlowMode;
  onChangeGlowMode?: (mode: AmbientGlowMode) => void;
  sfxEnabled?: boolean;
  onToggleSfx?: () => void;
  language: string;
  threads: ChatThreadSummary[];
  contacts: SavedContact[];
  onChangePrefs: (next: PersonalAiPreferences) => void;
  onChangeLanguage: (lang: string) => void;
  onSavePrefs: (next: PersonalAiPreferences) => Promise<void>;
  onAddContact: (label: string, phone: string) => void;
  onDeleteContact: (id: string) => void;
  onClearAllChats: () => Promise<void>;
  onOpenProfile: () => void;
  onSignOut: () => Promise<void>;
}

const LANGUAGE_OPTIONS = [
  'Auto',
  'Kannada + English',
  'Telugu + Kannada',
  'Kannada',
  'Telugu',
  'Hindi',
  'English',
  'Tamil',
];

type SettingsTab = 'general' | 'personalization' | 'data';

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  onClose,
  prefs,
  glowMode = 'rainbow',
  onChangeGlowMode,
  sfxEnabled = true,
  onToggleSfx,
  language,
  threads,
  contacts,
  onChangePrefs,
  onChangeLanguage,
  onSavePrefs,
  onAddContact,
  onDeleteContact,
  onClearAllChats,
  onOpenProfile,
  onSignOut,
}) => {
  const { data, apiFetch, refreshWorkspace } = useWorkspace();
  const [tab, setTab] = useState<SettingsTab>('general');
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [memoryDraft, setMemoryDraft] = useState('');
  const [addingMemory, setAddingMemory] = useState(false);
  const [clearingChats, setClearingChats] = useState(false);
  const [confirmDeleteAccount, setConfirmDeleteAccount] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [copiedPublicLink, setCopiedPublicLink] = useState(false);
  const [contactLabel, setContactLabel] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [customHexDraft, setCustomHexDraft] = useState(prefs.accentHex);

  useEffect(() => {
    setCustomHexDraft(prefs.accentHex);
  }, [prefs.accentHex]);

  const applyAccentInstant = (rawHex: string) => {
    const normalized = normalizeHexColor(rawHex);
    if (!normalized) return;
    setCustomHexDraft(normalized);
    onChangePrefs({ ...prefs, accentHex: normalized });
    try {
      localStorage.setItem('olymgate_accent_hex_v1', normalized);
    } catch {
      // ignore storage quota errors
    }
    if (onChangeGlowMode && glowMode !== 'off') {
      onChangeGlowMode('accent');
    }
  };

  if (!open) return null;

  const memories = data?.memory ?? [];
  const profileUsername = data?.profile?.username ?? '';
  const isAuthenticatedUser = Boolean(data?.isAuthenticated);

  const handleSave = async () => {
    setSaving(true);
    setStatusMsg(null);
    try {
      const canonicalVoice = resolveCanonicalVoiceId(prefs.voiceName);
      const cleaned: PersonalAiPreferences = {
        ...prefs,
        voiceName: canonicalVoice,
        aiName: sanitizeAiName(prefs.aiName),
      };
      savePersistedVoiceIdentity({
        voiceId: canonicalVoice,
        profileId: null,
        profileName: null,
        acousticStyleSummary: getYouthCompanionVoice(canonicalVoice).styleAnchor,
        speakingRate: 1.0,
        lockedAt: new Date().toISOString(),
      });
      onChangePrefs(cleaned);
      await onSavePrefs(cleaned);
      setStatusMsg('Settings saved.');
      window.setTimeout(() => setStatusMsg(null), 2200);
    } catch {
      setStatusMsg('Could not save settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    const content = memoryDraft.trim();
    if (!content || addingMemory) return;
    setAddingMemory(true);
    try {
      await apiFetch('/api/ai/memory', {
        method: 'POST',
        body: JSON.stringify({ content, category: 'preference' }),
      });
      setMemoryDraft('');
      await refreshWorkspace();
    } finally {
      setAddingMemory(false);
    }
  };

  const handleDeleteMemory = async (id: number) => {
    await apiFetch(`/api/ai/memory/${id}`, { method: 'DELETE' });
    await refreshWorkspace();
  };

  const handleSaveContact = (e: React.FormEvent) => {
    e.preventDefault();
    const label = contactLabel.trim();
    const normalized = normalizePhoneNumber(contactPhone);
    if (!label || !normalized) {
      setStatusMsg('Enter a contact name and valid phone number (7–15 digits).');
      return;
    }
    onAddContact(label, normalized);
    setContactLabel('');
    setContactPhone('');
    setStatusMsg(`Saved contact: ${label}`);
    window.setTimeout(() => setStatusMsg(null), 2000);
  };

  const handleCopyPublicProfileLink = () => {
    if (!profileUsername) {
      setStatusMsg('Set a username in your profile to share a public link.');
      return;
    }
    const shareUrl = `${window.location.origin}/?share=profile:${encodeURIComponent(profileUsername)}`;
    try {
      void navigator.clipboard.writeText(shareUrl);
      setCopiedPublicLink(true);
      setStatusMsg('Public profile link copied. Private chats and emails stay hidden.');
      window.setTimeout(() => setCopiedPublicLink(false), 2000);
    } catch {
      setStatusMsg(shareUrl);
    }
  };

  const handleDeleteAccount = async () => {
    if (!isAuthenticatedUser || deletingAccount) return;
    setDeletingAccount(true);
    setStatusMsg(null);
    try {
      await apiFetch('/api/account', { method: 'DELETE' });
      setConfirmDeleteAccount(false);
      await onSignOut();
      onClose();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Unable to delete account right now.');
    } finally {
      setDeletingAccount(false);
    }
  };

  const handleExportHistory = () => {
    const payload = JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        product: OLYMGATE_BRAND_NAME,
        threads,
        memories,
        contacts,
      },
      null,
      2
    );
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'olymgate-chat-history.json';
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 3000);
  };

  const handleClearHistory = async () => {
    setClearingChats(true);
    try {
      await onClearAllChats();
      setStatusMsg('All chat history cleared.');
      window.setTimeout(() => setStatusMsg(null), 2200);
    } finally {
      setClearingChats(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="OlymGate Settings"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60"
    >
      <div className="w-full max-w-xl max-h-[88vh] rounded-3xl bg-[var(--og-surface)] border border-[var(--og-border-strong)] shadow-2xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[var(--og-border)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <img
              src={OLYMGATE_LOGO_URL}
              alt="OlymGate logo"
              className="w-7 h-7 rounded-full object-cover"
            />
            <h2 className="font-display text-lg font-bold text-[var(--og-text-strong)]">
              Settings
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="p-1.5 rounded-full hover:bg-[var(--og-surface-hover)] text-[var(--og-muted)] hover:text-[var(--og-text-strong)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body — Strict Vertical Settings Stack */}
        <div
          data-testid="settings-vertical-body"
          className="flex-1 overflow-y-auto flex flex-col min-h-0"
        >
          {/* Vertical Settings Navigation */}
          <nav
            aria-label="Settings sections"
            className="border-b border-[var(--og-border)] px-5 py-3 flex flex-col gap-1.5 shrink-0"
          >
            {[
              { id: 'general' as SettingsTab, label: 'General', icon: Sliders },
              { id: 'personalization' as SettingsTab, label: 'Personalization', icon: Brain },
              { id: 'data' as SettingsTab, label: 'Data & History', icon: Database },
            ].map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--og-surface-2)] text-[var(--og-text-strong)]'
                      : 'text-[var(--og-muted)] hover:bg-[var(--og-surface-2)]/60 hover:text-[var(--og-text)]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Vertical Settings Options */}
          <div className="p-5 sm:p-6 flex flex-col gap-5">
            {tab === 'general' && (
              <div className="flex flex-col gap-5">
                {/* Customize Your AI Name */}
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="settings-ai-name"
                    className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--og-muted)]"
                  >
                    <OmnarisLogo sizeClass="w-5 h-5" />
                    <span>Customize Your AI Name</span>
                  </label>
                  <input
                    id="settings-ai-name"
                    type="text"
                    maxLength={36}
                    value={prefs.aiName}
                    onChange={(e) => onChangePrefs({ ...prefs, aiName: e.target.value })}
                    placeholder="e.g., Omnaris, Nova"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] text-sm text-[var(--og-text-strong)] placeholder:text-[var(--og-muted)] focus:outline-none focus:border-[var(--og-accent)]"
                  />
                  <p className="text-[11px] text-[var(--og-muted)]">
                    Omnaris is your conversational assistant — rename it anytime for chat and Live Voice.
                  </p>
                </div>

                {/* Theme — Vertical List */}
                <div className="flex flex-col gap-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[var(--og-muted)]">
                    Theme
                  </p>
                  <div className="flex flex-col gap-2">
                    {(
                      [
                        { id: 'dark', label: 'Dark Mode', icon: Moon },
                        { id: 'light', label: 'Light Mode', icon: Sun },
                      ] as Array<{
                        id: AppearanceMode;
                        label: string;
                        icon: React.ComponentType<{ className?: string }>;
                      }>
                    ).map((opt) => {
                      const Icon = opt.icon;
                      const active = prefs.appearance === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onChangePrefs({ ...prefs, appearance: opt.id })}
                          className={`w-full p-3 rounded-xl border flex items-center justify-between gap-2.5 text-sm font-medium cursor-pointer ${
                            active
                              ? 'border-[var(--og-accent)] bg-[var(--og-bg)] text-[var(--og-text-strong)]'
                              : 'border-[var(--og-border)] bg-[var(--og-bg)]/40 text-[var(--og-muted)]'
                          }`}
                        >
                          <span className="flex items-center gap-2.5">
                            <Icon className="w-4 h-4" />
                            <span>{opt.label}</span>
                          </span>
                          {active && <Check className="w-4 h-4" style={{ color: prefs.accentHex }} />}
                        </button>
                      );
                    })}
                  </div>
                </div>



                {/* Language — Full-Width Vertical Option */}
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="settings-lang"
                    className="block text-xs font-semibold uppercase tracking-wider text-[var(--og-muted)]"
                  >
                    Language
                  </label>
                  <select
                    id="settings-lang"
                    value={language}
                    onChange={(e) => onChangeLanguage(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] text-sm text-[var(--og-text-strong)]"
                  >
                    {LANGUAGE_OPTIONS.map((l) => (
                      <option key={l} value={l}>
                        {l}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Accent Theme Quick-Picker — Vertical Option List */}
                <div
                  data-testid="accent-theme-quick-picker"
                  className="rounded-2xl border border-[var(--og-border)] bg-[var(--og-bg)]/60 p-3.5 flex flex-col gap-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <Palette className="w-3.5 h-3.5" style={{ color: prefs.accentHex }} />
                      <p className="text-xs font-semibold uppercase tracking-wider text-[var(--og-muted)]">
                        Accent Theme Quick-Picker
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => applyAccentInstant(DEFAULT_AI_PREFERENCES.accentHex)}
                      aria-label="Reset accent theme to OlymGate Orange"
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-medium text-[var(--og-muted)] hover:text-[var(--og-text-strong)] hover:bg-[var(--og-surface-2)] transition-colors cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Default</span>
                    </button>
                  </div>

                  {/* Vertical Curated Accent Swatches */}
                  <div className="flex flex-col gap-1.5 max-h-56 overflow-y-auto pr-0.5">
                    {ACCENT_PRESETS.map((c) => {
                      const active = prefs.accentHex.toLowerCase() === c.hex.toLowerCase();
                      return (
                        <button
                          key={c.id}
                          type="button"
                          data-testid={`accent-preset-${c.id}`}
                          onClick={() => applyAccentInstant(c.hex)}
                          className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs font-medium transition-all cursor-pointer ${
                            active
                              ? 'bg-[var(--og-surface-2)] text-[var(--og-text-strong)] shadow-sm'
                              : 'border-[var(--og-border)] text-[var(--og-muted)] hover:text-[var(--og-text-strong)] hover:bg-[var(--og-surface-2)]/50'
                          }`}
                          style={{ borderColor: active ? c.hex : '' }}
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <span
                              className="w-3.5 h-3.5 rounded-full shrink-0 ring-1 ring-white/20"
                              style={{ backgroundColor: c.hex }}
                            />
                            <span className="truncate">{c.label}</span>
                          </span>
                          {active && <Check className="w-3.5 h-3.5 shrink-0" style={{ color: c.hex }} />}
                        </button>
                      );
                    })}
                  </div>

                  {/* Custom Hex Color Wheel + Live Preview (Vertical) */}
                  <div className="pt-2.5 border-t border-[var(--og-border)] flex flex-col gap-2.5">
                    <div className="flex items-center gap-2">
                      <label
                        htmlFor="settings-custom-accent-wheel"
                        className="text-[11px] font-medium text-[var(--og-muted)]"
                      >
                        Custom Hex
                      </label>
                      <input
                        id="settings-custom-accent-wheel"
                        data-testid="accent-color-wheel"
                        type="color"
                        value={normalizeHexColor(prefs.accentHex) ?? DEFAULT_AI_PREFERENCES.accentHex}
                        onChange={(e) => applyAccentInstant(e.target.value)}
                        aria-label="Pick custom accent color"
                        className="w-8 h-8 rounded-lg border border-[var(--og-border)] bg-transparent cursor-pointer p-0.5"
                      />
                      <input
                        type="text"
                        data-testid="accent-hex-input"
                        value={customHexDraft}
                        maxLength={7}
                        onChange={(e) => {
                          const val = e.target.value;
                          setCustomHexDraft(val);
                          const valid = normalizeHexColor(val);
                          if (valid) applyAccentInstant(valid);
                        }}
                        aria-label="Custom accent hex code"
                        placeholder="#ff6b00"
                        className="flex-1 px-2.5 py-1.5 rounded-lg bg-[var(--og-surface)] border border-[var(--og-border)] text-xs font-mono text-[var(--og-text-strong)] focus:outline-none focus:border-[var(--og-accent)]"
                      />
                    </div>

                    <div
                      data-testid="accent-live-preview"
                      className="w-full inline-flex items-center justify-center gap-2 px-3 py-1.5 rounded-lg border text-[11px] font-medium"
                      style={{
                        borderColor: prefs.accentHex,
                        backgroundColor: hexToSoftBg(prefs.accentHex, 0.14),
                        color: 'var(--og-text-strong)',
                      }}
                    >
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: prefs.accentHex }}
                      />
                      <span>Live Theme Preview</span>
                    </div>
                  </div>
                </div>

                {/* RGB Edge Aura Glow — Vertical Options */}
                {onChangeGlowMode && (
                  <div className="flex flex-col gap-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-[var(--og-muted)]">
                      RGB Edge Aura Glow
                    </p>
                    <p className="text-[11px] text-[var(--og-muted)]">
                      Tip: Double-tap any glowing edge of the screen anytime to toggle on/off.
                    </p>
                    <div className="flex flex-col gap-2">
                      {(
                        [
                          { id: 'rainbow', label: 'Omnaris Aurora' },
                          { id: 'accent', label: 'Selected Color' },
                          { id: 'off', label: 'Off' },
                        ] as Array<{ id: AmbientGlowMode; label: string }>
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onChangeGlowMode(opt.id)}
                          className={`w-full px-3.5 py-2.5 rounded-xl border text-xs font-medium flex items-center justify-between cursor-pointer ${
                            glowMode === opt.id
                              ? 'border-[var(--og-accent)] bg-[var(--og-bg)] text-[var(--og-text-strong)]'
                              : 'border-[var(--og-border)] text-[var(--og-muted)]'
                          }`}
                        >
                          <span>{opt.label}</span>
                          {glowMode === opt.id && (
                            <Check className="w-3.5 h-3.5" style={{ color: prefs.accentHex }} />
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {onToggleSfx && (
                  <div className="rounded-xl border border-[var(--og-border)] bg-[var(--og-bg)]/60 px-3.5 py-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {sfxEnabled ? (
                        <Volume2 className="w-4 h-4 shrink-0" style={{ color: prefs.accentHex }} />
                      ) : (
                        <VolumeX className="w-4 h-4 shrink-0 text-[var(--og-muted)]" />
                      )}
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[var(--og-text-strong)]">
                          Workspace Sound Effects
                        </p>
                        <p className="text-[11px] text-[var(--og-muted)]">
                          UI chimes, focus timer bells &amp; arrival effects
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={sfxEnabled}
                      aria-label="Toggle workspace sound effects in settings"
                      data-testid="settings-sfx-toggle"
                      onClick={onToggleSfx}
                      className="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border border-[var(--og-border-strong)] bg-[var(--og-surface-2)] transition-colors cursor-pointer"
                      style={{
                        backgroundColor: sfxEnabled ? prefs.accentHex : '',
                      }}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                          sfxEnabled ? 'translate-x-5' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSave()}
                  className="w-full px-5 py-2.5 rounded-xl text-sm font-semibold text-white inline-flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                  style={{ backgroundColor: prefs.accentHex }}
                >
                  {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Save Preferences</span>
                </button>
              </div>
            )}

            {tab === 'personalization' && (
              <div className="flex flex-col gap-5">
                <div className="flex flex-col gap-2">
                  <label
                    htmlFor="settings-custom-instructions"
                    className="block text-xs font-semibold uppercase tracking-wider text-[var(--og-muted)]"
                  >
                    Custom Instructions
                  </label>
                  <textarea
                    id="settings-custom-instructions"
                    rows={3}
                    value={prefs.customInstructions}
                    onChange={(e) =>
                      onChangePrefs({ ...prefs, customInstructions: e.target.value })
                    }
                    placeholder="Tell your assistant how you prefer answers (e.g., concise bullets, step-by-step proofs, code-first)..."
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] text-sm text-[var(--og-text-strong)] placeholder:text-[var(--og-muted)] focus:outline-none focus:border-[var(--og-accent)] resize-none"
                  />
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleSave()}
                    className="w-full px-4 py-2 rounded-xl text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
                    style={{ backgroundColor: prefs.accentHex }}
                  >
                    {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Save Instructions</span>
                  </button>
                </div>

                {/* Quick Call Contacts — Vertical Form */}
                <div className="flex flex-col gap-2.5 pt-3 border-t border-[var(--og-border)]">
                  <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--og-muted)]">
                    <Phone className="w-3.5 h-3.5" />
                    <span>Quick Call Contacts ({contacts.length})</span>
                  </div>
                  <p className="text-[11px] text-[var(--og-muted)]">
                    Save contacts like Father or Mother so saying &ldquo;Call my father&rdquo; dials instantly.
                  </p>
                  <form onSubmit={handleSaveContact} className="flex flex-col gap-2">
                    <input
                      type="text"
                      value={contactLabel}
                      onChange={(e) => setContactLabel(e.target.value)}
                      placeholder="Name (e.g. Father)"
                      aria-label="Contact name"
                      className="w-full px-3 py-2 rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] text-xs text-[var(--og-text-strong)] focus:outline-none"
                    />
                    <input
                      type="tel"
                      value={contactPhone}
                      onChange={(e) => setContactPhone(e.target.value)}
                      placeholder="+91 9876543210"
                      aria-label="Contact phone number"
                      className="w-full px-3 py-2 rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] text-xs text-[var(--og-text-strong)] focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="w-full px-3 py-2 rounded-xl text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      style={{ backgroundColor: prefs.accentHex }}
                      aria-label="Save contact"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Contact</span>
                    </button>
                  </form>
                  {contacts.length > 0 && (
                    <div className="flex flex-col gap-1.5 max-h-32 overflow-y-auto">
                      {contacts.map((c) => (
                        <div
                          key={c.id}
                          className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] text-xs"
                        >
                          <span className="text-[var(--og-text-strong)] font-medium">
                            {c.label}{' '}
                            <span className="text-[var(--og-muted)] font-normal">{c.phone}</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => onDeleteContact(c.id)}
                            aria-label={`Delete contact ${c.label}`}
                            className="text-[var(--og-muted)] hover:text-rose-400 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Saved Memory — Vertical Form */}
                <div className="flex flex-col gap-2.5 pt-3 border-t border-[var(--og-border)]">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[var(--og-muted)]">
                    Saved Memory ({memories.length})
                  </p>
                  <form onSubmit={handleAddMemory} className="flex flex-col gap-2">
                    <input
                      type="text"
                      value={memoryDraft}
                      onChange={(e) => setMemoryDraft(e.target.value)}
                      placeholder="Remember something about you..."
                      aria-label="Add memory item"
                      className="w-full px-3.5 py-2 rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] text-sm text-[var(--og-text-strong)] focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={addingMemory || !memoryDraft.trim()}
                      className="w-full px-3.5 py-2 rounded-xl text-xs font-semibold text-white inline-flex items-center justify-center gap-1 disabled:opacity-50 cursor-pointer"
                      style={{ backgroundColor: prefs.accentHex }}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Save Memory</span>
                    </button>
                  </form>

                  <div className="flex flex-col gap-1.5 max-h-36 overflow-y-auto">
                    {memories.length === 0 ? (
                      <p className="text-xs text-[var(--og-muted)]">No saved memory notes yet.</p>
                    ) : (
                      memories.map((m) => (
                        <div
                          key={m.id}
                          className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] text-xs"
                        >
                          <span className="text-[var(--og-text)]">{m.content}</span>
                          <button
                            type="button"
                            onClick={() => void handleDeleteMemory(m.id)}
                            aria-label="Delete memory"
                            className="text-[var(--og-muted)] hover:text-rose-400 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            )}

            {tab === 'data' && (
              <div className="flex flex-col gap-3.5">
                <div className="p-4 rounded-2xl bg-[var(--og-bg)] border border-[var(--og-border)] flex flex-col gap-2.5">
                  <div>
                    <p className="text-sm font-semibold text-[var(--og-text-strong)] inline-flex items-center gap-1.5">
                      <Link2 className="w-3.5 h-3.5 text-[var(--og-accent)]" />
                      <span>Public Profile Share Link</span>
                    </p>
                    <p className="text-xs text-[var(--og-muted)] mt-0.5">
                      Share only your public student bio, skills, and public projects. Private chats, email, and orders stay hidden.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyPublicProfileLink}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-[var(--og-surface-2)] hover:bg-[var(--og-surface-hover)] text-[var(--og-text-strong)] cursor-pointer"
                  >
                    {copiedPublicLink ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedPublicLink ? 'Copied' : 'Copy Link'}</span>
                  </button>
                </div>

                <div className="p-4 rounded-2xl bg-[var(--og-bg)] border border-[var(--og-border)] flex flex-col gap-2.5">
                  <div>
                    <p className="text-sm font-semibold text-[var(--og-text-strong)]">
                      Export Chat History
                    </p>
                    <p className="text-xs text-[var(--og-muted)] mt-0.5">
                      Download your {threads.length} saved conversations &amp; memories as JSON.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleExportHistory}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-[var(--og-surface-2)] hover:bg-[var(--og-surface-hover)] text-[var(--og-text-strong)] cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export</span>
                  </button>
                </div>

                <div className="p-4 rounded-2xl bg-[var(--og-bg)] border border-[var(--og-border)] flex flex-col gap-2.5">
                  <div>
                    <p className="text-sm font-semibold text-[var(--og-text-strong)]">
                      Clear All Chats
                    </p>
                    <p className="text-xs text-[var(--og-muted)] mt-0.5">
                      Permanently delete saved threads from your sidebar history.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={clearingChats}
                    onClick={() => void handleClearHistory()}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-rose-500/15 hover:bg-rose-500/25 text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{clearingChats ? 'Clearing...' : 'Clear All'}</span>
                  </button>
                </div>

                <div className="p-4 rounded-2xl bg-[var(--og-bg)] border border-rose-500/30 flex flex-col gap-3">
                  <div>
                    <p className="text-sm font-semibold text-[var(--og-text-strong)] inline-flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 text-rose-400" />
                      <span>Delete Account</span>
                    </p>
                    <p className="text-xs text-[var(--og-muted)] mt-0.5">
                      {isAuthenticatedUser
                        ? 'Permanently delete your account, private chats, saved memories, and personal records.'
                        : 'Sign in with a personal account to manage account deletion.'}
                    </p>
                  </div>
                  {!confirmDeleteAccount && (
                    <button
                      type="button"
                      disabled={!isAuthenticatedUser}
                      onClick={() => setConfirmDeleteAccount(true)}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-rose-500/15 hover:bg-rose-500/25 text-rose-400 disabled:opacity-45 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete Account</span>
                    </button>
                  )}

                  {confirmDeleteAccount && isAuthenticatedUser && (
                    <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 p-3 flex flex-col gap-2">
                      <p className="text-xs text-rose-300">
                        This permanently removes your account and private chats. Continue?
                      </p>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteAccount(false)}
                        disabled={deletingAccount}
                        className="w-full px-3 py-2 rounded-xl text-xs font-medium bg-[var(--og-surface-2)] text-[var(--og-text-strong)] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={deletingAccount}
                        onClick={() => void handleDeleteAccount()}
                        className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white cursor-pointer"
                      >
                        {deletingAccount && <Loader2 className="w-3 h-3 animate-spin" />}
                        <span>{deletingAccount ? 'Deleting...' : 'Confirm Delete'}</span>
                      </button>
                    </div>
                  )}
                </div>

                <div className="pt-1 flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenProfile();
                    }}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold bg-[var(--og-surface-2)] hover:bg-[var(--og-surface-hover)] text-[var(--og-text-strong)] cursor-pointer"
                  >
                    <User className="w-3.5 h-3.5" />
                    <span>Edit Personal Profile</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void onSignOut()}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold bg-[var(--og-surface-2)] hover:bg-[var(--og-surface-hover)] text-rose-400 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign Out</span>
                  </button>
                </div>
              </div>
            )}

            {statusMsg && (
              <p className="text-xs font-medium text-emerald-400">{statusMsg}</p>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-[var(--og-border)] flex items-center justify-between text-[11px] text-[var(--og-muted)]">
          <span>{OLYMGATE_BRAND_NAME}</span>
          <span>{OLYMGATE_ATTRIBUTION}</span>
        </div>
      </div>
    </div>
  );
};
