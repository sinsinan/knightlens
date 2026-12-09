import React from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import {
  Archive,
  BookOpen,
  CheckCircle2,
  FolderOpen,
  Home,
  Puzzle,
  Settings,
  Swords,
  TrendingUp,
} from 'lucide-react';
import { useGameVault } from '../context/GameVaultContext';
import { loadAgentConfig } from '../storage/agentSettings';
import { BrandMark } from './BrandMark';

export const Navbar: React.FC = () => {
  const { userHandle, savedGames, saveNotice } = useGameVault();
  const location = useLocation();
  const [hasCustomAgent, setHasCustomAgent] = React.useState(
    () => loadAgentConfig().provider !== 'builtin',
  );

  React.useEffect(() => {
    setHasCustomAgent(loadAgentConfig().provider !== 'builtin');
    const onConfigUpdate = () =>
      setHasCustomAgent(loadAgentConfig().provider !== 'builtin');
    window.addEventListener('knightlens-agent-config', onConfigUpdate);
    return () => {
      window.removeEventListener('knightlens-agent-config', onConfigUpdate);
    };
  }, [location.pathname]);

  const railLinkClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center justify-between gap-2.5 px-3 py-2 text-[13px] font-medium transition border-l-2 rounded-r-[4px] ${
      isActive
        ? 'bg-[#201c18] text-[#ede6d6] border-[#c9964a]'
        : 'text-[#a89f91] hover:text-[#ede6d6] hover:bg-[#1c1815] border-transparent'
    }`;

  const bottomTabClass = ({ isActive }: { isActive: boolean }) =>
    `relative flex flex-col items-center justify-center gap-1 min-h-[44px] py-1.5 text-[11px] font-medium transition active:scale-95 ${
      isActive ? 'text-[#c9964a]' : 'text-[#756c60] hover:text-[#ede6d6]'
    }`;

  return (
    <>
      {/* Desktop Quiet Left Sidebar Rail */}
      <aside className="hidden lg:flex lg:flex-col lg:w-[224px] lg:shrink-0 lg:sticky lg:top-0 lg:h-screen bg-[#161311] border-r border-[#ede6d6]/[0.08] select-none">
        <div className="px-5 pt-6 pb-5 border-b border-[#ede6d6]/[0.07]">
          <Link to="/" aria-label="KnightLens Home">
            <BrandMark showWordmark />
          </Link>
        </div>

        <nav className="px-3 py-4 space-y-0.5 flex-1 overflow-y-auto" aria-label="Primary">
          <NavLink to="/" end className={railLinkClass}>
            {({ isActive }) => (
              <span className="inline-flex items-center gap-2.5">
                <Home
                  className={`w-4 h-4 stroke-[1.6] ${
                    isActive ? 'text-[#c9964a]' : 'text-[#756c60]'
                  }`}
                />
                <span>Home</span>
              </span>
            )}
          </NavLink>

          <NavLink to="/games" className={railLinkClass}>
            {({ isActive }) => (
              <>
                <span className="inline-flex items-center gap-2.5">
                  <Archive
                    className={`w-4 h-4 stroke-[1.6] ${
                      isActive ? 'text-[#c9964a]' : 'text-[#756c60]'
                    }`}
                  />
                  <span>Games</span>
                </span>
                {savedGames.length > 0 && (
                  <span className="font-mono text-[11px] text-[#756c60] tabular-nums">
                    {savedGames.length}
                  </span>
                )}
              </>
            )}
          </NavLink>

          <NavLink to="/play" className={railLinkClass}>
            {({ isActive }) => (
              <span className="inline-flex items-center gap-2.5">
                <Swords
                  className={`w-4 h-4 stroke-[1.6] ${
                    isActive ? 'text-[#c9964a]' : 'text-[#756c60]'
                  }`}
                />
                <span>Play</span>
              </span>
            )}
          </NavLink>

          <NavLink to="/puzzles" className={railLinkClass}>
            {({ isActive }) => (
              <span className="inline-flex items-center gap-2.5">
                <Puzzle
                  className={`w-4 h-4 stroke-[1.6] ${
                    isActive ? 'text-[#c9964a]' : 'text-[#756c60]'
                  }`}
                />
                <span>Puzzles</span>
              </span>
            )}
          </NavLink>

          <NavLink to="/insights" className={railLinkClass}>
            {({ isActive }) => (
              <span className="inline-flex items-center gap-2.5">
                <TrendingUp
                  className={`w-4 h-4 stroke-[1.6] ${
                    isActive ? 'text-[#c9964a]' : 'text-[#756c60]'
                  }`}
                />
                <span>Progress</span>
              </span>
            )}
          </NavLink>

          <NavLink to="/learn" className={railLinkClass}>
            {({ isActive }) => (
              <span className="inline-flex items-center gap-2.5">
                <BookOpen
                  className={`w-4 h-4 stroke-[1.6] ${
                    isActive ? 'text-[#c9964a]' : 'text-[#756c60]'
                  }`}
                />
                <span>Learn</span>
              </span>
            )}
          </NavLink>
        </nav>

        {saveNotice && (
          <div className="px-3 pb-2">
            <Link
              to="/insights"
              className="flex items-center gap-2 px-3 py-1.5 rounded-[4px] bg-[#7fa36b]/15 border border-[#7fa36b]/30 text-[11px] font-medium text-[#c5d9b8] transition hover:bg-[#7fa36b]/20"
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-[#7fa36b] shrink-0" />
              <span className="truncate">{saveNotice}</span>
            </Link>
          </div>
        )}

        <div className="mt-auto border-t border-[#ede6d6]/[0.08] px-3 py-3 space-y-0.5">
          <NavLink to="/agent" className={railLinkClass}>
            {({ isActive }) => (
              <>
                <span className="inline-flex items-center gap-2.5">
                  <Settings
                    className={`w-4 h-4 stroke-[1.6] ${
                      isActive ? 'text-[#c9964a]' : 'text-[#756c60]'
                    }`}
                  />
                  <span>Study Plan</span>
                </span>
                {hasCustomAgent && (
                  <span
                    className="w-1.5 h-1.5 rounded-full bg-[#c9964a]"
                    title="External AI connected"
                  />
                )}
              </>
            )}
          </NavLink>

          <NavLink to="/import" className={railLinkClass}>
            {({ isActive }) => (
              <span className="inline-flex items-center gap-2.5 min-w-0">
                <FolderOpen
                  className={`w-4 h-4 stroke-[1.6] shrink-0 ${
                    isActive ? 'text-[#c9964a]' : 'text-[#756c60]'
                  }`}
                />
                <span className="truncate">
                  {userHandle ? userHandle : 'Import Games'}
                </span>
              </span>
            )}
          </NavLink>

          <div className="px-3 pt-3 text-[10px] leading-relaxed text-[#756c60]">
            <div>GPL-3.0 · Open Source</div>
            <div>Not affiliated with Chess.com or Lichess.</div>
          </div>
        </div>
      </aside>

      {/* Mobile / Tablet Slim Native Top Header */}
      <header className="lg:hidden bg-[#161311]/95 backdrop-blur-sm border-b border-[#ede6d6]/[0.08] sticky top-0 z-40 pt-safe select-none">
        <div className="px-4 py-2.5 flex items-center justify-between gap-2">
          <Link to="/" aria-label="KnightLens Home">
            <BrandMark showWordmark compact />
          </Link>

          <div className="flex items-center gap-1.5">
            <Link
              to="/learn"
              title="Chess Basics & Rules"
              aria-label="Learn Chess"
              className="inline-flex items-center justify-center w-9 h-9 rounded-[4px] bg-[#1c1815] border border-[#ede6d6]/[0.09] text-[#a89f91] hover:text-[#ede6d6] transition"
            >
              <BookOpen className="w-4 h-4" />
            </Link>
            <Link
              to="/import"
              className="inline-flex items-center gap-1.5 h-9 px-2.5 rounded-[4px] bg-[#1c1815] border border-[#ede6d6]/[0.09] text-xs font-medium text-[#ede6d6]"
            >
              <FolderOpen className="w-3.5 h-3.5 text-[#a89f91]" />
              <span className="max-w-[92px] truncate">
                {userHandle || 'Import'}
              </span>
            </Link>
            <Link
              to="/agent"
              title="Study Plan & Coach Settings"
              aria-label="Coach Settings"
              className="relative inline-flex items-center justify-center w-9 h-9 rounded-[4px] bg-[#1c1815] border border-[#ede6d6]/[0.09] text-[#a89f91] hover:text-[#ede6d6] transition"
            >
              <Settings className="w-4 h-4" />
              {hasCustomAgent && (
                <span
                  className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-[#c9964a]"
                  aria-hidden="true"
                />
              )}
            </Link>
          </div>
        </div>
      </header>

      {/* Mobile / Tablet Fixed Bottom Tab Bar */}
      <nav
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-[#161311]/95 backdrop-blur-md border-t border-[#ede6d6]/[0.09] pb-safe select-none"
        aria-label="Mobile Navigation"
      >
        <div className="grid grid-cols-5 h-16 max-w-lg mx-auto">
          <NavLink to="/" end className={bottomTabClass}>
            {({ isActive }) => (
              <>
                {isActive && (
                  <span className="absolute top-0 inset-x-4 h-0.5 rounded-full bg-[#c9964a]" />
                )}
                <Home className="w-5 h-5 stroke-[1.7]" />
                <span>Home</span>
              </>
            )}
          </NavLink>

          <NavLink to="/games" className={bottomTabClass}>
            {({ isActive }) => (
              <>
                {isActive && (
                  <span className="absolute top-0 inset-x-4 h-0.5 rounded-full bg-[#c9964a]" />
                )}
                <div className="relative">
                  <Archive className="w-5 h-5 stroke-[1.7]" />
                  {savedGames.length > 0 && (
                    <span className="absolute -top-1.5 -right-3 px-1 min-w-[16px] h-4 rounded-full bg-[#241f1a] border border-[#ede6d6]/[0.12] font-mono text-[9px] leading-none flex items-center justify-center text-[#ede6d6] tabular-nums">
                      {savedGames.length > 99 ? '99+' : savedGames.length}
                    </span>
                  )}
                </div>
                <span>Games</span>
              </>
            )}
          </NavLink>

          <NavLink to="/play" className={bottomTabClass}>
            {({ isActive }) => (
              <>
                {isActive && (
                  <span className="absolute top-0 inset-x-4 h-0.5 rounded-full bg-[#c9964a]" />
                )}
                <Swords className="w-5 h-5 stroke-[1.7]" />
                <span>Play</span>
              </>
            )}
          </NavLink>

          <NavLink to="/puzzles" className={bottomTabClass}>
            {({ isActive }) => (
              <>
                {isActive && (
                  <span className="absolute top-0 inset-x-4 h-0.5 rounded-full bg-[#c9964a]" />
                )}
                <Puzzle className="w-5 h-5 stroke-[1.7]" />
                <span>Puzzles</span>
              </>
            )}
          </NavLink>

          <NavLink to="/insights" className={bottomTabClass}>
            {({ isActive }) => (
              <>
                {isActive && (
                  <span className="absolute top-0 inset-x-4 h-0.5 rounded-full bg-[#c9964a]" />
                )}
                <TrendingUp className="w-5 h-5 stroke-[1.7]" />
                <span>Progress</span>
              </>
            )}
          </NavLink>
        </div>
      </nav>
    </>
  );
};
