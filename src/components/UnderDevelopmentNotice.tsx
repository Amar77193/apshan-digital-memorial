import { useEffect } from 'react';
import { ArrowLeft, Compass, Home } from 'lucide-react';
import type { SectionId } from '../types/memorial';
import type { ResolvedMenuItem, UnderDevelopmentNoticeConfig } from '../types/visibility';

interface UnderDevelopmentNoticeProps {
  notice: UnderDevelopmentNoticeConfig;
  availableSections: ResolvedMenuItem[];
  canGoBack?: boolean;
  isAdminPreview?: boolean;
  onReturnHome: () => void;
  onReturnPrevious?: () => void;
  onNavigate: (section: SectionId) => void;
  onExitPreview?: () => void;
}

export function UnderDevelopmentNotice({
  notice,
  availableSections,
  canGoBack = false,
  isAdminPreview = false,
  onReturnHome,
  onReturnPrevious,
  onNavigate,
  onExitPreview,
}: UnderDevelopmentNoticeProps) {
  useEffect(() => {
    const existing = document.querySelector('meta[name="robots"]') as HTMLMetaElement | null;
    const prevContent = existing?.content || '';
    let meta = existing;
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'robots';
      document.head.appendChild(meta);
    }
    meta.content = 'noindex, nofollow';
    return () => {
      if (existing) {
        existing.content = prevContent || 'index, follow';
      } else if (meta && meta.parentNode) {
        meta.parentNode.removeChild(meta);
      }
    };
  }, []);

  const exploreItems = availableSections
    .filter((s) => s.id !== 'home' && s.effectiveAction === 'open')
    .slice(0, 6);

  return (
    <section className="min-h-[68vh] flex items-center justify-center px-5 py-16 md:py-24 bg-[#F5F1E9]">
      <div className="max-w-2xl w-full bg-[#FAF7F2] border border-[#D8D1C6] p-8 md:p-12 text-center space-y-6">
        <div className="space-y-3">
          <p className="inline-flex items-center justify-center px-3 py-1 rounded-[2px] border border-[#0468C7] bg-[#057CEB] text-[10.5px] font-medium uppercase tracking-[0.16em] text-white shadow-[0_1px_3px_rgba(5,124,235,0.28)] nav-soon-box">
            {notice.statusLabel || 'Under Development'}
          </p>
          <h1 className="font-serif text-3xl md:text-4xl text-[#232323] leading-tight">
            {notice.heading}
          </h1>
          <div className="w-12 h-px bg-[#057CEB]/45 mx-auto" />
        </div>

        <p className="text-sm md:text-[15px] leading-[1.75] text-[#4E4840] max-w-xl mx-auto">
          {notice.message}
        </p>

        {(notice.expectedDate || notice.contactNote) && (
          <div className="pt-2 space-y-1 text-xs text-[#6E5B4A]">
            {notice.expectedDate && (
              <p>
                <span className="font-medium text-[#3E3A35]">Expected availability:</span>{' '}
                {notice.expectedDate}
              </p>
            )}
            {notice.contactNote && <p>{notice.contactNote}</p>}
          </div>
        )}

        <div className="pt-4 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onReturnHome}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#232323] text-[#F5F1E9] text-xs font-medium hover:bg-[#3A3834] transition-colors cursor-pointer"
          >
            <Home className="w-3.5 h-3.5" strokeWidth={1.6} />
            Return to Home
          </button>

          {canGoBack && onReturnPrevious && (
            <button
              type="button"
              onClick={onReturnPrevious}
              className="inline-flex items-center gap-2 px-5 py-2.5 border border-[#B8B3AA] bg-[#F5F1E9] text-[#232323] text-xs font-medium hover:border-[#232323] transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" strokeWidth={1.6} />
              Return to Previous Page
            </button>
          )}

          {isAdminPreview && onExitPreview && (
            <button
              type="button"
              onClick={onExitPreview}
              className="inline-flex items-center gap-2 px-5 py-2.5 border border-[#445648] text-[#445648] text-xs font-medium hover:bg-[#E2ECE3] transition-colors cursor-pointer"
            >
              Exit Visitor Preview
            </button>
          )}
        </div>

        {exploreItems.length > 0 && (
          <div className="pt-8 mt-6 border-t border-[#E5DFD3] space-y-4">
            <div className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.14em] text-[#6E5B4A]">
              <Compass className="w-3.5 h-3.5" strokeWidth={1.5} />
              Explore Available Sections
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              {exploreItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  className="px-4 py-2 border border-[#D8D1C6] bg-[#F5F1E9] text-xs text-[#232323] hover:border-[#445648] hover:text-[#445648] transition-colors cursor-pointer"
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
