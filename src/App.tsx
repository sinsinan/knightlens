import { Suspense, lazy, useEffect } from 'react';
import { Loader2 } from 'lucide-react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Navbar } from './components/Navbar';
import {
  BUG_REPORT_URL,
  FEATURE_REQUEST_URL,
  GITHUB_REPO_URL,
} from './constants/links';
import { GameVaultProvider } from './context/GameVaultContext';
import { applyRouteMeta } from './utils/seo';

const HomePage = lazy(() =>
  import('./pages/HomePage').then((m) => ({ default: m.HomePage })),
);
const GamesPage = lazy(() =>
  import('./pages/GamesPage').then((m) => ({ default: m.GamesPage })),
);
const InsightsPage = lazy(() =>
  import('./pages/InsightsPage').then((m) => ({ default: m.InsightsPage })),
);
const ImportPage = lazy(() =>
  import('./pages/ImportPage').then((m) => ({ default: m.ImportPage })),
);
const PlayForkPage = lazy(() =>
  import('./pages/PlayForkPage').then((m) => ({ default: m.PlayForkPage })),
);
const PuzzlesPage = lazy(() =>
  import('./pages/PuzzlesPage').then((m) => ({ default: m.PuzzlesPage })),
);
const LearnPage = lazy(() =>
  import('./pages/LearnPage').then((m) => ({ default: m.LearnPage })),
);
const AgentPage = lazy(() =>
  import('./pages/AgentPage').then((m) => ({ default: m.AgentPage })),
);
const GameReviewPage = lazy(() =>
  import('./pages/GameReviewPage').then((m) => ({ default: m.GameReviewPage })),
);

const RouteLoadingFallback = () => (
  <div className="max-w-[1160px] w-full mx-auto p-10 flex items-center justify-center gap-2 text-xs text-[#a89f91]">
    <Loader2 className="w-4 h-4 animate-spin text-[#c9964a]" />
    <span>Loading view...</span>
  </div>
);

const ScrollToTop = () => {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
};

const RouteMeta = () => {
  const { pathname } = useLocation();
  useEffect(() => {
    applyRouteMeta(pathname);
  }, [pathname]);
  return null;
};

export function App() {
  const { pathname } = useLocation();
  const isFocusedReview = pathname.startsWith('/game/');
  const hideMobileFooter =
    isFocusedReview || pathname === '/play' || pathname === '/puzzles';

  return (
    <GameVaultProvider>
      <ScrollToTop />
      <RouteMeta />
      <div className="min-h-dvh bg-[#12100e] text-[#ede6d6] flex flex-col lg:flex-row">
        <Navbar />
        <div
          className={`flex-1 min-w-0 flex flex-col ${
            isFocusedReview ? 'pb-dock-safe lg:pb-0' : 'pb-nav-safe lg:pb-0'
          }`}
        >
          <div className="flex-1">
            <ErrorBoundary>
              <Suspense fallback={<RouteLoadingFallback />}>
                <Routes>
                  <Route path="/" element={<HomePage />} />
                  <Route path="/games" element={<GamesPage />} />
                  <Route path="/insights" element={<InsightsPage />} />
                  <Route path="/coach" element={<Navigate to="/insights" replace />} />
                  <Route path="/import" element={<ImportPage />} />
                  <Route path="/play" element={<PlayForkPage />} />
                  <Route path="/puzzles" element={<PuzzlesPage />} />
                  <Route path="/learn" element={<LearnPage />} />
                  <Route path="/agent" element={<AgentPage />} />
                  <Route path="/game/:gameSlug" element={<GameReviewPage />} />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </Suspense>
            </ErrorBoundary>
          </div>
          {!hideMobileFooter && (
            <footer className="lg:hidden border-t border-[#ede6d6]/[0.07] bg-[#161311] px-4 py-3 text-center text-[11px] text-[#756c60] space-y-1">
              <div className="flex items-center justify-center flex-wrap gap-x-4 gap-y-1">
                <a
                  href={FEATURE_REQUEST_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center min-h-[36px] px-1 text-[#c9964a] hover:text-[#d9aa63] transition"
                >
                  Request Feature
                </a>
                <a
                  href={BUG_REPORT_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center min-h-[36px] px-1 text-[#a89f91] hover:text-[#ede6d6] transition"
                >
                  Report Bug
                </a>
                <a
                  href={GITHUB_REPO_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center min-h-[36px] px-1 text-[#a89f91] hover:text-[#ede6d6] transition"
                >
                  GitHub
                </a>
              </div>
              <div>
                KnightLens · Open-source chess study (GPL-3.0) · Not affiliated with Chess.com or Lichess.
              </div>
            </footer>
          )}
        </div>
      </div>
    </GameVaultProvider>
  );
}

export default App;
