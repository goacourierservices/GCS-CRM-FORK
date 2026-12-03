import { cn } from './ui';

export const GCS_LOGO_SRC = '/assets/aistudio/image_a7458f7f.png';

/** Subtle Goan heritage church & palm skyline SVG accent */
export function GoaSkylineSilhouette({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 180 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M28 64V34M28 34C21 29 14 31 10 35M28 34C22 25 14 23 9 25M28 34C32 25 40 24 45 27M28 34C36 30 43 32 46 37"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path
        d="M44 64V42M44 42C38 38 33 40 30 43M44 42C49 37 55 38 58 42"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <path d="M72 64V32L82 22L92 32V64H72Z" fill="currentColor" fillOpacity="0.45" />
      <path d="M92 64V16L106 6L120 16V64H92Z" fill="currentColor" fillOpacity="0.65" />
      <path d="M120 64V32L130 22L140 32V64H120Z" fill="currentColor" fillOpacity="0.45" />
      <path d="M106 1V8M102.5 4H109.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <rect x="102" y="22" width="8" height="12" rx="4" fill="#072E66" fillOpacity="0.65" />
      <rect x="101" y="44" width="10" height="20" rx="5" fill="#072E66" fillOpacity="0.65" />
      <rect x="78" y="40" width="6" height="10" rx="3" fill="#072E66" fillOpacity="0.55" />
      <rect x="128" y="40" width="6" height="10" rx="3" fill="#072E66" fillOpacity="0.55" />
      <path d="M52 64C76 55 128 53 176 64H52Z" fill="currentColor" fillOpacity="0.35" />
    </svg>
  );
}

export function GcsBrandLogo({
  variant = 'helpdesk',
  className,
}: {
  variant?: 'helpdesk' | 'compact' | 'pill' | 'sidebar' | 'iconOnly' | 'header' | 'footer' | 'light';
  className?: string;
}) {
  if (variant === 'iconOnly') {
    return (
      <div
        className={cn(
          'inline-flex items-center justify-center rounded-xl bg-white p-1.5 shadow-sm border border-white/30 shrink-0',
          className
        )}
      >
        <img
          src={GCS_LOGO_SRC}
          alt="Goa Courier Services™ Official Logo"
          className="h-7 w-auto object-contain select-none"
        />
      </div>
    );
  }

  if (variant === 'pill') {
    return (
      <div
        className={cn(
          'inline-flex items-center justify-center rounded-xl bg-white px-3.5 py-2 shadow-sm border border-white/25 shrink-0',
          className
        )}
      >
        <img
          src={GCS_LOGO_SRC}
          alt="Goa Courier Services™ Official Logo"
          className="h-9 w-auto object-contain select-none"
        />
      </div>
    );
  }

  if (variant === 'helpdesk') {
    return (
      <div className={cn('inline-flex items-center gap-3 shrink-0', className)}>
        <img
          src={GCS_LOGO_SRC}
          alt="Goa Courier Services™ Official Logo"
          className="h-9 sm:h-10 w-auto object-contain select-none"
        />
        <span className="h-5 w-px bg-[#D6E3F2] hidden sm:inline-block" aria-hidden="true" />
        <span className="hidden sm:inline-block text-[11px] font-bold tracking-[0.16em] text-[#5C7089] uppercase">
          HELPDESK
        </span>
      </div>
    );
  }

  if (variant === 'compact') {
    return (
      <div className={cn('inline-flex items-center gap-2.5 shrink-0', className)}>
        <img
          src={GCS_LOGO_SRC}
          alt="Goa Courier Services™ Official Logo"
          className="h-8 sm:h-9 w-auto object-contain select-none"
        />
        <span className="font-display font-bold text-sm text-[#0B4A99] tracking-tight whitespace-nowrap">
          GCS Helpdesk
        </span>
      </div>
    );
  }

  if (variant === 'sidebar') {
    return (
      <div className={cn('inline-flex items-center gap-2.5 shrink-0', className)}>
        <div className="flex items-center justify-center rounded-xl bg-white px-2 py-1 shadow-xs border border-white/20 shrink-0">
          <img
            src={GCS_LOGO_SRC}
            alt="Goa Courier Services™ Official Logo"
            className="h-7 w-auto object-contain select-none"
          />
        </div>
        <span className="font-display font-bold text-[15px] text-white tracking-tight whitespace-nowrap">
          Helpdesk
        </span>
      </div>
    );
  }

  const isDarkSurface = variant === 'header';

  return (
    <div className={cn('inline-flex items-center gap-3 shrink-0', className)}>
      <div
        className={cn(
          'flex items-center justify-center rounded-lg shrink-0 overflow-hidden bg-white',
          isDarkSurface ? 'px-2 py-1 border border-white/25 shadow-xs' : 'px-1.5 py-0.5 border border-[#D6E3F2]'
        )}
      >
        <img
          src={GCS_LOGO_SRC}
          alt="Goa Courier Services™ Official Logo"
          className={cn('w-auto object-contain select-none', variant === 'footer' ? 'h-9' : 'h-9 sm:h-10')}
        />
      </div>

      <div className="min-w-0 leading-none">
        <div
          className={cn(
            'font-display font-extrabold tracking-tight whitespace-nowrap text-[14px] sm:text-[15px]',
            isDarkSurface ? 'text-white' : 'text-[#0B4A99]'
          )}
        >
          GOA COURIER SERVICES<sup className="text-[9px] font-bold ml-0.5">™</sup>
        </div>
        <div
          className={cn(
            'font-semibold tracking-[0.14em] mt-1 whitespace-nowrap text-[10px]',
            isDarkSurface ? 'text-[#9EC5ED]' : 'text-[#5C7089]'
          )}
        >
          GCS HELPDESK
        </div>
      </div>
    </div>
  );
}
