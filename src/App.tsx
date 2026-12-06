import React, { useMemo, useState } from 'react';
import {
  Brain,
  Compass,
  Loader2,
  Menu,
  Rocket,
  Shield,
  Users,
  X,
} from 'lucide-react';
import { WorkspaceProvider, useWorkspace } from './context/WorkspaceContext';
import { LandingPage } from './components/LandingPage';
import { WhoAreYouModal } from './components/WhoAreYouModal';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { DashboardOverview } from './components/modules/DashboardOverview';
import { AiEngineView } from './components/modules/AiEngineView';
import { VoiceAiView } from './components/modules/VoiceAiView';
import { ActionAgentView } from './components/modules/ActionAgentView';
import { MindLinkView } from './components/modules/MindLinkView';
import { SkillExchangeView } from './components/modules/SkillExchangeView';
import { MentorNetworkView } from './components/modules/MentorNetworkView';
import { InnovationLabView } from './components/modules/InnovationLabView';
import { OpportunitiesEarningView } from './components/modules/OpportunitiesEarningView';
import { MarketplaceServiceView } from './components/modules/MarketplaceServiceView';
import { KnowledgeLibraryView } from './components/modules/KnowledgeLibraryView';
import { CreativeStudioView } from './components/modules/CreativeStudioView';
import { AdminConsoleView } from './components/modules/AdminConsoleView';
import type { WorkspaceSection } from './types/olymgate';

interface NavGroup {
  id: string;
  label: string;
  defaultSection: WorkspaceSection;
  items: { id: WorkspaceSection; title: string }[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    id: 'intelligence',
    label: 'Intelligence',
    defaultSection: 'ai-engine',
    items: [
      { id: 'dashboard', title: 'Dashboard' },
      { id: 'ai-engine', title: 'OlymGate AI' },
      { id: 'voice-ai', title: 'Voice AI' },
      { id: 'action-agent', title: 'Action Agent' },
    ],
  },
  {
    id: 'society',
    label: 'Society',
    defaultSection: 'mindlink',
    items: [
      { id: 'mindlink', title: 'MindLink' },
      { id: 'skills', title: 'Skill Exchange' },
      { id: 'mentors', title: 'Mentor Network' },
    ],
  },
  {
    id: 'discovery',
    label: 'Discovery',
    defaultSection: 'opportunities',
    items: [
      { id: 'innovation', title: 'Innovation Lab' },
      { id: 'opportunities', title: 'Opportunities' },
      { id: 'marketplace', title: 'Marketplace' },
      { id: 'library', title: 'Library & Passport' },
    ],
  },
  {
    id: 'identity',
    label: 'Identity',
    defaultSection: 'studio',
    items: [
      { id: 'studio', title: 'Creative Studio' },
      { id: 'admin', title: 'Admin & Safety' },
    ],
  },
];

const RAIL_ICONS: {
  id: string;
  label: string;
  target: WorkspaceSection;
  matchSections: WorkspaceSection[];
  Icon: React.FC<{ className?: string }>;
}[] = [
  {
    id: 'intelligence',
    label: 'Intelligence & AI Engine',
    target: 'ai-engine',
    matchSections: ['dashboard', 'ai-engine', 'voice-ai'],
    Icon: Brain,
  },
  {
    id: 'action',
    label: 'Action Agent',
    target: 'action-agent',
    matchSections: ['action-agent'],
    Icon: Rocket,
  },
  {
    id: 'society',
    label: 'Society & Mentors',
    target: 'mindlink',
    matchSections: ['mindlink', 'skills', 'mentors'],
    Icon: Users,
  },
  {
    id: 'discovery',
    label: 'Discovery & Marketplace',
    target: 'opportunities',
    matchSections: ['innovation', 'opportunities', 'marketplace', 'library'],
    Icon: Compass,
  },
  {
    id: 'identity',
    label: 'Creative Studio & Safety',
    target: 'studio',
    matchSections: ['studio', 'admin'],
    Icon: Shield,
  },
];

const OlymGateShell: React.FC = () => {
  const {
    data,
    loading,
    error,
    authBusy,
    authError,
    signInWithGoogle,
    signOut,
    refreshWorkspace,
  } = useWorkspace();

  const initialAutoStart = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('autostart') === '1';
  }, []);

  const [inWorkspace, setInWorkspace] = useState(initialAutoStart);
  const [whoAreYouOpen, setWhoAreYouOpen] = useState(false);
  const [section, setSection] = useState<WorkspaceSection>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleEnterWorkspace = (target: WorkspaceSection = 'dashboard') => {
    setSection(target);
    setInWorkspace(true);
  };

  const handleAfterAuth = (signedProfile: { onboardingCompleted: boolean }) => {
    if (!signedProfile.onboardingCompleted) {
      setWhoAreYouOpen(true);
    } else {
      setSection('dashboard');
      setInWorkspace(true);
    }
  };

  const mustCompleteOnboarding =
    Boolean(data?.isAuthenticated) &&
    Boolean(data?.profile) &&
    !data!.profile.onboardingCompleted;

  if ((whoAreYouOpen || mustCompleteOnboarding) && data?.profile) {
    return (
      <>
        <WhoAreYouModal
          profile={data.profile}
          onCompleted={() => {
            setWhoAreYouOpen(false);
            setSection('dashboard');
            setInWorkspace(true);
          }}
          onCancel={
            mustCompleteOnboarding
              ? undefined
              : () => {
                  setWhoAreYouOpen(false);
                }
          }
        />
        <OfflineIndicator />
      </>
    );
  }

  if (!inWorkspace) {
    return (
      <>
        <LandingPage
          onEnterWorkspace={handleEnterWorkspace}
          onAuthenticated={handleAfterAuth}
          onOpenWhoAreYou={() => setWhoAreYouOpen(true)}
          isAuthenticated={Boolean(data?.isAuthenticated)}
          profile={data?.profile}
          customLogoUrl={data?.profile?.customLogoUrl}
        />
        <OfflineIndicator />
      </>
    );
  }

  const renderSection = () => {
    if (loading && !data) {
      return (
        <div className="py-24 flex flex-col items-center justify-center gap-3 text-[#f0f0ff]/70">
          <Loader2 className="w-6 h-6 animate-spin text-[#9d8df1]" />
          <p className="meta-label">Initializing OlymGate Workspace...</p>
        </div>
      );
    }

    if (error && !data) {
      return (
        <div className="galactic-card p-8 text-center space-y-4 max-w-lg mx-auto my-12 border-rose-400/50">
          <p className="font-mono text-xs text-rose-300">{error}</p>
          <button
            type="button"
            onClick={refreshWorkspace}
            className="btn-orbit-solid px-5 py-2.5 text-xs"
          >
            Retry Connection
          </button>
        </div>
      );
    }

    switch (section) {
      case 'dashboard':
        return <DashboardOverview onNavigate={setSection} />;
      case 'ai-engine':
        return <AiEngineView />;
      case 'voice-ai':
        return <VoiceAiView />;
      case 'action-agent':
        return <ActionAgentView />;
      case 'mindlink':
        return <MindLinkView />;
      case 'skills':
        return <SkillExchangeView />;
      case 'mentors':
        return <MentorNetworkView />;
      case 'innovation':
        return <InnovationLabView />;
      case 'opportunities':
        return <OpportunitiesEarningView onNavigate={setSection} />;
      case 'marketplace':
        return <MarketplaceServiceView />;
      case 'library':
        return <KnowledgeLibraryView />;
      case 'studio':
        return <CreativeStudioView />;
      case 'admin':
        return <AdminConsoleView />;
    }
  };

  const sidebarNav = (
    <div className="flex flex-col h-full bg-[#090916]/80 backdrop-blur-xl px-6 py-7 overflow-y-auto">
      <div className="flex items-center justify-between mb-6">
        <span className="meta-label">Workspace Sectors</span>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Close navigation menu"
          className="lg:hidden p-1 text-[#f0f0ff]/60 hover:text-[#9d8df1]"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav aria-label="Workspace modules" className="space-y-6">
        {NAV_GROUPS.map((group) => (
          <div key={group.id}>
            <p className="meta-label mb-2.5">{group.label}</p>
            <div className="space-y-1">
              {group.items.map((item) => {
                const active = section === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setSection(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full text-left py-1.5 text-[0.95rem] transition-all whitespace-nowrap truncate ${
                      active
                        ? 'font-extrabold text-white border-l-2 border-[#9d8df1] pl-3 bg-[#9d8df1]/10'
                        : 'font-light text-[#f0f0ff]/65 hover:text-white pl-1'
                    }`}
                  >
                    {item.title}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {authError && (
        <p className="mt-6 font-mono text-[11px] text-rose-300 leading-relaxed">{authError}</p>
      )}
    </div>
  );

  const customBgStyle = data?.profile?.dashboardBgUrl
    ? {
        backgroundImage: `linear-gradient(rgba(1, 1, 3, 0.78), rgba(1, 1, 3, 0.88)), url(${data.profile.dashboardBgUrl})`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundAttachment: 'fixed',
      }
    : undefined;

  const isThreePaneAi = section === 'ai-engine';

  return (
    <div
      className="relative min-h-screen lg:h-screen bg-[#010103] text-[#f0f0ff] flex flex-col lg:overflow-hidden"
      style={customBgStyle}
    >
      {/* Fixed 3D Galaxy Scene Background & Satellite Decoration */}
      {!data?.profile?.dashboardBgUrl && <div className="galaxy-field" aria-hidden="true" />}
      <div className="satellite hidden md:block" aria-hidden="true" />

      {/* Cosmic Header */}
      <header className="relative z-20 shrink-0 bg-[#010103]/65 backdrop-blur-xl border-b border-[#9d8df1]/30 px-4 sm:px-8 py-3.5 sm:py-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Open navigation menu"
            className="lg:hidden p-1.5 text-[#f0f0ff] hover:text-[#9d8df1] shrink-0"
          >
            <Menu className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => setInWorkspace(false)}
            aria-label="Return to OlymGate overview page"
            className="inline-flex items-center gap-2.5 text-left focus:outline-none whitespace-nowrap shrink-0"
          >
            {data?.profile?.customLogoUrl && (
              <img
                src={data.profile.customLogoUrl}
                alt="Custom OlymGate logo"
                referrerPolicy="no-referrer"
                className="w-7 h-7 sm:w-8 sm:h-8 object-contain border border-[#9d8df1]/40 bg-[#0a0a18] p-0.5"
              />
            )}
            <span className="logo-3d text-2xl sm:text-3xl leading-none">
              OLYM<span className="text-[#9d8df1]">_</span>GATE
            </span>
          </button>
        </div>

        <div className="flex items-center gap-4 sm:gap-7 shrink-0">
          <button
            type="button"
            onClick={() => setSection('voice-ai')}
            className={`font-mono text-[11px] uppercase tracking-[0.14em] transition-colors whitespace-nowrap shrink-0 ${
              section === 'voice-ai'
                ? 'text-[#9d8df1] font-bold'
                : 'text-[#f0f0ff]/75 hover:text-[#9d8df1]'
            }`}
          >
            Voice AI
          </button>
          <button
            type="button"
            onClick={() => setSection('studio')}
            className="hidden sm:inline-block font-mono text-[11px] uppercase tracking-[0.14em] text-[#f0f0ff] hover:text-[#9d8df1] transition-colors whitespace-nowrap truncate max-w-[170px]"
          >
            {data?.profile?.fullName ?? 'Explorer'}
          </button>
        </div>
      </header>

      {/* Dual-Rail Cosmic Workspace Container */}
      <div className="relative z-10 flex-1 min-h-0 flex lg:overflow-hidden">
        {/* Desktop Icon Rail (72px) */}
        <aside
          aria-label="Quick sector rail"
          className="hidden lg:flex w-[72px] shrink-0 bg-black/65 border-r border-[#9d8df1]/30 flex-col items-center py-6 gap-4"
        >
          {RAIL_ICONS.map(({ id, label, target, matchSections, Icon }) => {
            const active = matchSections.includes(section);
            return (
              <button
                key={id}
                type="button"
                title={label}
                aria-label={label}
                onClick={() => setSection(target)}
                className={`w-10 h-10 flex items-center justify-center border transition-all ${
                  active
                    ? 'bg-[#9d8df1]/20 border-[#9d8df1] text-white shadow-[0_0_16px_rgba(157,141,241,0.45)]'
                    : 'bg-transparent border-transparent text-[#f0f0ff]/55 hover:text-[#9d8df1] hover:border-[#9d8df1]/40'
                }`}
              >
                <Icon className="w-5 h-5" />
              </button>
            );
          })}
        </aside>

        {/* Desktop Sub-Nav Frosted Glass Rail (248px) */}
        <aside className="hidden lg:block w-[248px] shrink-0 border-r border-[#9d8df1]/30 bg-white/[0.04] backdrop-blur-xl overflow-y-auto">
          {sidebarNav}
        </aside>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div className="w-72 max-w-[85vw] h-full border-r border-[#9d8df1]/40 bg-[#050510]">
              {sidebarNav}
            </div>
            <button
              type="button"
              aria-label="Close backdrop"
              onClick={() => setMobileMenuOpen(false)}
              className="flex-1 bg-black/70 backdrop-blur-xs"
            />
          </div>
        )}

        {/* Main Cosmic Viewport */}
        <main
          className={`flex-1 min-w-0 ${
            isThreePaneAi
              ? 'lg:overflow-hidden flex flex-col'
              : 'overflow-y-auto px-6 sm:px-10 py-8 sm:py-10'
          }`}
        >
          {isThreePaneAi ? (
            renderSection()
          ) : (
            <div className="max-w-5xl mx-auto w-full">{renderSection()}</div>
          )}
        </main>
      </div>

      {/* Solid Black Cosmic Bottom Footer */}
      <footer className="relative z-20 shrink-0 bg-black border-t border-[#9d8df1]/30 px-5 sm:px-8 py-3 flex flex-wrap items-center justify-between gap-4">
        <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#f0f0ff]/60">
          OlymGate · Powered by Morpheous Rockefeller
        </span>
        <div className="flex items-center gap-4 shrink-0">
          <PWAInstallButton compact />
          {data?.isAuthenticated ? (
            <button
              type="button"
              disabled={authBusy}
              onClick={signOut}
              className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#f0f0ff]/80 hover:text-[#9d8df1] transition-colors whitespace-nowrap shrink-0"
            >
              Sign Out
            </button>
          ) : (
            <button
              type="button"
              disabled={authBusy}
              onClick={signInWithGoogle}
              className="btn-orbit-solid px-3.5 py-1 text-[11px] whitespace-nowrap shrink-0"
            >
              Sign in with Google
            </button>
          )}
        </div>
      </footer>

      <OfflineIndicator />
    </div>
  );
};

export default function App() {
  return (
    <WorkspaceProvider>
      <OlymGateShell />
    </WorkspaceProvider>
  );
}
