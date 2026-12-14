import React, { Component, Suspense, lazy, useState } from 'react';
import {
  AlertCircle,
  Box,
  Briefcase,
  Compass,
  FileCheck2,
  GraduationCap,
  Hash,
  Layers,
  Lightbulb,
  Loader2,
  Palette,
  RefreshCw,
  Rocket,
  ShoppingBag,
  Sparkles,
  Truck,
  Users,
} from 'lucide-react';
import type { EcosystemSection, WorkspaceSection } from '../types/olymgate';
import { normalizeWorkspaceSection } from '../utils/ecosystemNavRules';
import type { LightningChatTarget } from './modules/LightningChatDrawer';

// Lazy-loaded workspace modules so phones parse only the active menu instead of all 26 modules upfront
const HomeWorkspace = lazy(() =>
  import('./modules/HomeWorkspace').then((m) => ({ default: m.HomeWorkspace }))
);
const LearningWorkspace = lazy(() =>
  import('./modules/LearningWorkspace').then((m) => ({ default: m.LearningWorkspace }))
);
const CommunitiesWorkspace = lazy(() =>
  import('./modules/CommunitiesWorkspace').then((m) => ({ default: m.CommunitiesWorkspace }))
);
const CareerGuidanceView = lazy(() =>
  import('./modules/CareerGuidanceView').then((m) => ({ default: m.CareerGuidanceView }))
);
const StartupBuilderView = lazy(() =>
  import('./modules/StartupBuilderView').then((m) => ({ default: m.StartupBuilderView }))
);
const ServicesDeliveryView = lazy(() =>
  import('./modules/ServicesDeliveryView').then((m) => ({ default: m.ServicesDeliveryView }))
);
const ProfilePortfolioView = lazy(() =>
  import('./modules/ProfilePortfolioView').then((m) => ({ default: m.ProfilePortfolioView }))
);
const MissionsWorkspace = lazy(() =>
  import('./modules/MissionsWorkspace').then((m) => ({ default: m.MissionsWorkspace }))
);
const MindLinkView = lazy(() =>
  import('./modules/MindLinkView').then((m) => ({ default: m.MindLinkView }))
);
const OpportunitiesEarningView = lazy(() =>
  import('./modules/OpportunitiesEarningView').then((m) => ({ default: m.OpportunitiesEarningView }))
);
const ActionAgentView = lazy(() =>
  import('./modules/ActionAgentView').then((m) => ({ default: m.ActionAgentView }))
);
const SkillExchangeView = lazy(() =>
  import('./modules/SkillExchangeView').then((m) => ({ default: m.SkillExchangeView }))
);
const InnovationLabView = lazy(() =>
  import('./modules/InnovationLabView').then((m) => ({ default: m.InnovationLabView }))
);
const CreativeStudioView = lazy(() =>
  import('./modules/CreativeStudioView').then((m) => ({ default: m.CreativeStudioView }))
);
const MarketplaceServiceView = lazy(() =>
  import('./modules/MarketplaceServiceView').then((m) => ({ default: m.MarketplaceServiceView }))
);
const MentorNetworkView = lazy(() =>
  import('./modules/MentorNetworkView').then((m) => ({ default: m.MentorNetworkView }))
);
const SuperIntelligenceLab = lazy(() =>
  import('./modules/SuperIntelligenceLab').then((m) => ({ default: m.SuperIntelligenceLab }))
);
const ThreeDStudioLab = lazy(() =>
  import('./modules/ThreeDStudioLab').then((m) => ({ default: m.ThreeDStudioLab }))
);
const OlymGateWorkView = lazy(() =>
  import('./modules/OlymGateWorkView').then((m) => ({ default: m.OlymGateWorkView }))
);
const LaunchpadShowcaseView = lazy(() =>
  import('./modules/LaunchpadShowcaseView').then((m) => ({ default: m.LaunchpadShowcaseView }))
);
const NexusWorkspace = lazy(() =>
  import('./modules/NexusWorkspace').then((m) => ({ default: m.NexusWorkspace }))
);
const VirtualLabsHub = lazy(() =>
  import('./modules/VirtualLabsHub').then((m) => ({ default: m.VirtualLabsHub }))
);
const Portfolio3DShowcaseView = lazy(() =>
  import('./modules/Portfolio3DShowcaseView').then((m) => ({ default: m.Portfolio3DShowcaseView }))
);
const AiTutoringStudio = lazy(() =>
  import('./modules/AiTutoringStudio').then((m) => ({ default: m.AiTutoringStudio }))
);
const PeerStudyRoomsWorkspace = lazy(() =>
  import('./modules/PeerStudyRoomsWorkspace').then((m) => ({ default: m.PeerStudyRoomsWorkspace }))
);
const SkillsArenaView = lazy(() =>
  import('./modules/SkillsArenaView').then((m) => ({ default: m.SkillsArenaView }))
);
const VoiceStudioWorkspace = lazy(() =>
  import('./modules/VoiceStudioWorkspace').then((m) => ({ default: m.VoiceStudioWorkspace }))
);

interface WorkspaceErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

class WorkspaceErrorBoundary extends Component<
  { sectionKey: string; children: React.ReactNode },
  WorkspaceErrorBoundaryState
> {
  state: WorkspaceErrorBoundaryState = { hasError: false, errorMessage: '' };

  static getDerivedStateFromError(error: Error): WorkspaceErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'This workspace encountered an unexpected error.',
    };
  }

  componentDidUpdate(prevProps: { sectionKey: string }) {
    if (prevProps.sectionKey !== this.props.sectionKey && this.state.hasError) {
      this.setState({ hasError: false, errorMessage: '' });
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="max-w-lg mx-auto px-6 py-16 text-center space-y-4">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-400">
            <AlertCircle className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-semibold text-[var(--og-text-strong)]">
            Workspace failed to load
          </h2>
          <p className="text-sm text-[var(--og-muted)]">{this.state.errorMessage}</p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false, errorMessage: '' })}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--og-accent)] text-white text-sm font-medium cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Retry</span>
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

const WorkspaceLoadingFallback: React.FC = () => (
  <div className="flex flex-col items-center justify-center py-20 gap-3 text-[var(--og-muted)]">
    <Loader2 className="w-6 h-6 animate-spin text-[var(--og-accent)]" />
    <p className="text-xs font-medium">Loading workspace...</p>
  </div>
);

interface EcosystemWorkspaceRouterProps {
  section: EcosystemSection;
  aiName: string;
  onNavigate: (section: EcosystemSection) => void;
  onAskAi: (prompt: string) => void;
  onOpenLiveVoice: () => void;
  onOpenLightningChat: (target: LightningChatTarget) => void;
  savedItemTitles: string[];
  onVoiceSettingsChanged?: (params: {
    defaultProfile: import('../utils/voiceStudioRules').CustomVoiceProfile | null;
    expressionSettings: import('../utils/voiceExpressionEngine').VoiceExpressionSettings;
  }) => void;
}

export const EcosystemWorkspaceRouter: React.FC<EcosystemWorkspaceRouterProps> = ({
  section,
  aiName,
  onNavigate,
  onAskAi,
  onOpenLiveVoice,
  onOpenLightningChat,
  savedItemTitles,
  onVoiceSettingsChanged,
}) => {
  const [connectTab, setConnectTab] = useState<'peers' | 'communities'>('peers');
  const [discoverTab, setDiscoverTab] = useState<'opportunities' | 'assistant' | 'career' | 'mentors'>('opportunities');
  const [createTab, setCreateTab] = useState<
    'super-lab' | '3d-lab' | 'innovation' | 'business' | 'creative' | 'skills'
  >('super-lab');
  const [marketTab, setMarketTab] = useState<'marketplace' | 'work' | 'services'>('marketplace');

  const handleLegacyNavigate = (target: WorkspaceSection) => {
    if (target === 'action-agent') {
      setDiscoverTab('assistant');
      onNavigate('discover');
      return;
    }
    if (target === 'communities') {
      setConnectTab('communities');
      onNavigate('connections');
      return;
    }
    if (target === 'career') {
      setDiscoverTab('career');
      onNavigate('discover');
      return;
    }
    if (target === 'mentorship' || target === 'mentors') {
      setDiscoverTab('mentors');
      onNavigate('discover');
      return;
    }
    if (target === 'business') {
      setCreateTab('business');
      onNavigate('create');
      return;
    }
    if (target === 'creative' || target === 'studio') {
      setCreateTab('creative');
      onNavigate('create');
      return;
    }
    if (target === 'skills') {
      setCreateTab('skills');
      onNavigate('create');
      return;
    }
    if (target === 'services') {
      setMarketTab('services');
      onNavigate('marketplace');
      return;
    }
    onNavigate(normalizeWorkspaceSection(target));
  };

  const renderSection = (): React.ReactNode => {
  if (section === 'home') {
    return (
      <HomeWorkspace
        aiName={aiName}
        onNavigate={onNavigate}
        onAskAi={onAskAi}
        onOpenLiveVoice={onOpenLiveVoice}
        savedItemTitles={savedItemTitles}
      />
    );
  }

  if (section === 'voice-studio') {
    return (
      <VoiceStudioWorkspace
        onVoiceSettingsChanged={onVoiceSettingsChanged}
        onOpenLiveVoice={onOpenLiveVoice}
      />
    );
  }

  if (section === 'ai-tutoring') {
    return <AiTutoringStudio onOpenLiveVoice={onOpenLiveVoice} onAskAi={onAskAi} />;
  }

  if (section === 'study-rooms') {
    return <PeerStudyRoomsWorkspace />;
  }

  if (section === 'skills-arena') {
    return <SkillsArenaView onAskAi={onAskAi} />;
  }

  if (section === 'nexus') {
    return <NexusWorkspace />;
  }

  if (section === 'universal-lab') {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-8 py-6 sm:py-8">
        <VirtualLabsHub onAskAi={onAskAi} defaultLab="universal" />
      </div>
    );
  }

  if (section === 'portfolio') {
    return <Portfolio3DShowcaseView onNavigate={onNavigate} onAskAi={onAskAi} />;
  }

  if (section === 'learning') {
    return <LearningWorkspace onAskAi={onAskAi} />;
  }

  if (section === 'missions') {
    return <MissionsWorkspace onNavigate={onNavigate} onAskAi={onAskAi} />;
  }

  if (section === 'launchpad') {
    return (
      <LaunchpadShowcaseView
        onAskAi={onAskAi}
        onOpenLightningChat={onOpenLightningChat}
      />
    );
  }

  if (section === 'profile') {
    return <ProfilePortfolioView onNavigate={onNavigate} />;
  }

  if (section === 'connections') {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-8 py-6 sm:py-8 space-y-6">
        <div
          role="tablist"
          aria-label="Connect workspace sections"
          className="flex flex-wrap gap-2 border-b border-[var(--og-border)] pb-3"
        >
          <button
            type="button"
            role="tab"
            aria-selected={connectTab === 'peers'}
            onClick={() => setConnectTab('peers')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium cursor-pointer transition-colors ${
              connectTab === 'peers'
                ? 'bg-[var(--og-accent)] text-white'
                : 'bg-[var(--og-surface)] border border-[var(--og-border)] text-[var(--og-text)] hover:bg-[var(--og-surface-hover)]'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Peers &amp; Matching</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={connectTab === 'communities'}
            onClick={() => setConnectTab('communities')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium cursor-pointer transition-colors ${
              connectTab === 'communities'
                ? 'bg-[var(--og-accent)] text-white'
                : 'bg-[var(--og-surface)] border border-[var(--og-border)] text-[var(--og-text)] hover:bg-[var(--og-surface-hover)]'
            }`}
          >
            <Hash className="w-4 h-4" />
            <span>Communities</span>
          </button>
        </div>

        {connectTab === 'peers' ? (
          <div className="og-legacy-wrap">
            <MindLinkView onOpenLightningChat={onOpenLightningChat} />
          </div>
        ) : (
          <CommunitiesWorkspace />
        )}
      </div>
    );
  }

  if (section === 'discover') {
    const tabs = [
      { id: 'opportunities' as const, label: 'Opportunities', icon: <Briefcase className="w-4 h-4" /> },
      { id: 'assistant' as const, label: 'Application Assistant', icon: <FileCheck2 className="w-4 h-4" /> },
      { id: 'career' as const, label: 'Career Guidance', icon: <Compass className="w-4 h-4" /> },
      { id: 'mentors' as const, label: 'Mentors', icon: <GraduationCap className="w-4 h-4" /> },
    ];
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-8 py-6 sm:py-8 space-y-6">
        <div
          role="tablist"
          aria-label="Discover workspace sections"
          className="flex flex-wrap gap-2 border-b border-[var(--og-border)] pb-3"
        >
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={discoverTab === tab.id}
              onClick={() => setDiscoverTab(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium cursor-pointer transition-colors ${
                discoverTab === tab.id
                  ? 'bg-[var(--og-accent)] text-white'
                  : 'bg-[var(--og-surface)] border border-[var(--og-border)] text-[var(--og-text)] hover:bg-[var(--og-surface-hover)]'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        {discoverTab === 'opportunities' && (
          <div className="og-legacy-wrap">
            <OpportunitiesEarningView onNavigate={handleLegacyNavigate} />
          </div>
        )}
        {discoverTab === 'assistant' && (
          <div className="og-legacy-wrap">
            <ActionAgentView />
          </div>
        )}
        {discoverTab === 'career' && <CareerGuidanceView />}
        {discoverTab === 'mentors' && (
          <div className="og-legacy-wrap">
            <MentorNetworkView />
          </div>
        )}
      </div>
    );
  }

  if (section === 'create') {
    const tabs = [
      { id: 'super-lab' as const, label: 'AI Super-Lab', icon: <Sparkles className="w-4 h-4" /> },
      { id: '3d-lab' as const, label: '3D Studio Lab', icon: <Box className="w-4 h-4" /> },
      { id: 'innovation' as const, label: 'Innovation Lab', icon: <Lightbulb className="w-4 h-4" /> },
      { id: 'business' as const, label: 'Build Your Business', icon: <Rocket className="w-4 h-4" /> },
      { id: 'creative' as const, label: 'Creative Studio', icon: <Palette className="w-4 h-4" /> },
      { id: 'skills' as const, label: 'Skills Hub', icon: <Layers className="w-4 h-4" /> },
    ];
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-8 py-6 sm:py-8 space-y-6">
        <div
          role="tablist"
          aria-label="Create workspace sections"
          className="flex flex-wrap gap-2 border-b border-[var(--og-border)] pb-3"
        >
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={createTab === tab.id}
              onClick={() => setCreateTab(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium cursor-pointer transition-colors ${
                createTab === tab.id
                  ? 'bg-[var(--og-accent)] text-white'
                  : 'bg-[var(--og-surface)] border border-[var(--og-border)] text-[var(--og-text)] hover:bg-[var(--og-surface-hover)]'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        {createTab === 'super-lab' && <SuperIntelligenceLab />}
        {createTab === '3d-lab' && <ThreeDStudioLab />}
        {createTab === 'innovation' && (
          <div className="og-legacy-wrap">
            <InnovationLabView />
          </div>
        )}
        {createTab === 'business' && <StartupBuilderView />}
        {createTab === 'creative' && (
          <div className="og-legacy-wrap">
            <CreativeStudioView />
          </div>
        )}
        {createTab === 'skills' && (
          <div className="og-legacy-wrap">
            <SkillExchangeView />
          </div>
        )}
      </div>
    );
  }

  // Marketplace & Student Economy Hub
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-8 py-6 sm:py-8 space-y-6">
      <div
        role="tablist"
        aria-label="Marketplace workspace sections"
        className="inline-flex items-center gap-1 p-1 rounded-xl bg-[var(--og-surface)] border border-[var(--og-border)]"
      >
        <button
          type="button"
          role="tab"
          aria-selected={marketTab === 'marketplace'}
          onClick={() => setMarketTab('marketplace')}
          className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors whitespace-nowrap ${
            marketTab === 'marketplace'
              ? 'bg-[var(--og-surface-2)] text-[var(--og-text-strong)]'
              : 'text-[var(--og-muted)] hover:text-[var(--og-text-strong)]'
          }`}
        >
          <ShoppingBag
            className={`w-3.5 h-3.5 ${marketTab === 'marketplace' ? 'text-[var(--og-accent)]' : ''}`}
          />
          <span>Marketplace &amp; Maps</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={marketTab === 'work'}
          onClick={() => setMarketTab('work')}
          className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors whitespace-nowrap ${
            marketTab === 'work'
              ? 'bg-[var(--og-surface-2)] text-[var(--og-text-strong)]'
              : 'text-[var(--og-muted)] hover:text-[var(--og-text-strong)]'
          }`}
        >
          <Briefcase
            className={`w-3.5 h-3.5 ${marketTab === 'work' ? 'text-[var(--og-accent)]' : ''}`}
          />
          <span>OlymGate Work</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={marketTab === 'services'}
          onClick={() => setMarketTab('services')}
          className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors whitespace-nowrap ${
            marketTab === 'services'
              ? 'bg-[var(--og-surface-2)] text-[var(--og-text-strong)]'
              : 'text-[var(--og-muted)] hover:text-[var(--og-text-strong)]'
          }`}
        >
          <Truck
            className={`w-3.5 h-3.5 ${marketTab === 'services' ? 'text-[var(--og-accent)]' : ''}`}
          />
          <span>Services &amp; Delivery</span>
        </button>
      </div>

      {marketTab === 'marketplace' ? (
        <MarketplaceServiceView />
      ) : marketTab === 'work' ? (
        <OlymGateWorkView />
      ) : (
        <ServicesDeliveryView />
      )}
    </div>
  );
  };

  return (
    <WorkspaceErrorBoundary sectionKey={section}>
      <Suspense fallback={<WorkspaceLoadingFallback />}>{renderSection()}</Suspense>
    </WorkspaceErrorBoundary>
  );
};
