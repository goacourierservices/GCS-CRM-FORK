import { cn } from './ui';

export const GCS_LOGO_SRC = '/assets/aistudio/image_a7458f7f.png';

/** Subtle Goan heritage church & palm skyline SVG accent for header right corner */
export function GoaSkylineSilhouette({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 180 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Palm fronds left */}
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
      {/* Goan Baroque Church Facade */}
      <path d="M72 64V32L82 22L92 32V64H72Z" fill="currentColor" fillOpacity="0.45" />
      <path d="M92 64V16L106 6L120 16V64H92Z" fill="currentColor" fillOpacity="0.65" />
      <path d="M120 64V32L130 22L140 32V64H120Z" fill="currentColor" fillOpacity="0.45" />
      {/* Cross spire */}
      <path d="M106 1V8M102.5 4H109.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      {/* Arched church windows */}
      <rect x="102" y="22" width="8" height="12" rx="4" fill="#0B1F35" fillOpacity="0.65" />
      <rect x="101" y="44" width="10" height="20" rx="5" fill="#0B1F35" fillOpacity="0.65" />
      <rect x="78" y="40" width="6" height="10" rx="3" fill="#0B1F35" fillOpacity="0.55" />
      <rect x="128" y="40" width="6" height="10" rx="3" fill="#0B1F35" fillOpacity="0.55" />
      {/* Coastal hill */}
      <path d="M52 64C76 55 128 53 176 64H52Z" fill="currentColor" fillOpacity="0.35" />
    </svg>
  );
}

export function GcsBrandLogo({
  variant = 'header',
  className,
}: {
  variant?: 'header' | 'sidebar' | 'footer' | 'light';
  className?: string;
}) {
  const isDarkSurface = variant === 'header' || variant === 'sidebar';

  return (
    <div className={cn('inline-flex items-center shrink-0', variant === 'sidebar' ? 'gap-2.5' : 'gap-3', className)}>
      <div
        className={cn(
          'flex items-center justify-center rounded-lg shrink-0 overflow-hidden bg-white',
          variant === 'sidebar'
            ? 'px-1.5 py-0.5 border border-white/25 shadow-xs'
            : isDarkSurface
            ? 'px-2 py-1 border border-white/25 shadow-xs'
            : 'px-1.5 py-0.5 border border-[#E3EAF2]'
        )}
      >
        <img
          src={GCS_LOGO_SRC}
          alt="Goa Courier Services™ Official Logo"
          className={cn(
            'w-auto object-contain select-none',
            variant === 'sidebar' ? 'h-7' : variant === 'footer' ? 'h-9' : 'h-9 sm:h-10'
          )}
        />
      </div>

      <div className="min-w-0 leading-none">
        <div
          className={cn(
            'font-display font-extrabold tracking-tight whitespace-nowrap',
            variant === 'sidebar' ? 'text-[12px]' : 'text-[14px] sm:text-[15px]',
            isDarkSurface ? 'text-white' : 'text-[#102C49]'
          )}
        >
          GOA COURIER SERVICES<sup className="text-[9px] font-bold ml-0.5">™</sup>
        </div>
        <div
          className={cn(
            'font-semibold tracking-[0.14em] mt-1 whitespace-nowrap',
            variant === 'sidebar' ? 'text-[9.5px]' : 'text-[10px]',
            isDarkSurface ? 'text-[#9EC5ED]' : 'text-[#65758A]'
          )}
        >
          {variant === 'sidebar' ? 'STAFF OPERATIONS' : 'GCS HELPDESK'}
        </div>
      </div>
    </div>
  );
}
