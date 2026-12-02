import React from 'react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function Button({
  variant = 'primary',
  size = 'md',
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'accent' | 'outline' | 'danger' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
}) {
  const variants = {
    primary:
      'bg-[#102C49] text-white hover:bg-[#0B1F35] border border-[#102C49] shadow-2xs active:translate-y-px',
    secondary:
      'bg-[#C8202F] text-white hover:bg-[#AA1926] border border-[#C8202F] shadow-2xs active:translate-y-px',
    accent:
      'bg-[#1675D1] text-white hover:bg-[#1262B0] border border-[#1675D1] shadow-2xs active:translate-y-px',
    outline:
      'border border-[#E3EAF2] bg-white text-[#142A43] hover:bg-[#F5F8FC] hover:border-[#C7D5E4]',
    danger: 'bg-[#C8202F] text-white hover:bg-[#AA1926] border border-[#C8202F]',
    ghost: 'text-[#65758A] hover:bg-[#EAF3FC]/70 hover:text-[#102C49] border border-transparent',
  };
  const sizes = {
    sm: 'px-3.5 py-1.5 text-xs min-h-[34px]',
    md: 'px-4 py-2 text-sm min-h-[40px]',
    lg: 'px-6 py-2.5 text-sm min-h-[44px]',
  };
  return (
    <button
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-lg font-semibold whitespace-nowrap shrink-0 transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1675D1] focus-visible:ring-offset-1 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer',
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    />
  );
}

export function Card({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'rounded-xl border border-[#E3EAF2] bg-white shadow-[0_1px_2px_rgba(16,44,73,0.04)]',
        className
      )}
      {...props}
    />
  );
}

const STATUS_STYLES: Record<string, { badge: string; label: string }> = {
  NEW: { badge: 'bg-[#EAF3FC] text-[#102C49] border-[#C5DCF5]', label: 'Submitted' },
  ASSIGNED: { badge: 'bg-[#EEF2FF] text-[#2B3D8F] border-[#D5DDFB]', label: 'Assigned' },
  IN_PROGRESS: { badge: 'bg-[#FEF6E6] text-[#9A630C] border-[#F4DDA9]', label: 'In Progress' },
  AWAITING_CUSTOMER: { badge: 'bg-[#F3EEFE] text-[#5B2E91] border-[#DECFF9]', label: 'Awaiting Customer' },
  AWAITING_PARTNER: { badge: 'bg-[#FFF2E8] text-[#9E4710] border-[#F6D3B8]', label: 'Awaiting Partner' },
  ESCALATED: { badge: 'bg-[#FDECEF] text-[#9E1724] border-[#F6C4CC]', label: 'Escalated' },
  RESOLVED: { badge: 'bg-[#E9F8F1] text-[#0E6E4A] border-[#BCE6D3]', label: 'Resolved' },
  CLOSED: { badge: 'bg-[#F1F5F9] text-[#475569] border-[#CBD5E1]', label: 'Closed' },
  REOPENED: { badge: 'bg-[#FDECEF] text-[#9E1724] border-[#F6C4CC]', label: 'Reopened' },
};

const PRIORITY_STYLES: Record<string, string> = {
  URGENT: 'bg-[#C8202F] text-white border border-[#C8202F]',
  HIGH: 'bg-[#FEF6E6] text-[#9A630C] border border-[#F4DDA9]',
  NORMAL: 'bg-[#EAF3FC] text-[#1675D1] border border-[#C5DCF5]',
  LOW: 'bg-[#F5F8FC] text-[#65758A] border border-[#E3EAF2]',
};

export function StatusBadge({ status, friendly }: { status: string; friendly?: boolean }) {
  const style = STATUS_STYLES[status] || {
    badge: 'bg-[#F5F8FC] text-[#142A43] border-[#E3EAF2]',
    label: status.replaceAll('_', ' '),
  };
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-md border px-2.5 py-0.5 text-[11px] font-semibold tracking-tight whitespace-nowrap shrink-0',
        style.badge
      )}
    >
      {friendly ? style.label : status.replaceAll('_', ' ')}
    </span>
  );
}

export function PriorityBadge({ priority }: { priority: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold tracking-wide whitespace-nowrap shrink-0',
        PRIORITY_STYLES[priority] || 'bg-[#F5F8FC] text-[#65758A] border border-[#E3EAF2]'
      )}
    >
      {priority}
    </span>
  );
}

export function Input({ className, ...props }: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        'w-full min-h-[42px] rounded-lg border border-[#E3EAF2] bg-white px-3.5 py-2 text-sm text-[#142A43] placeholder:text-[#65758A]/70 transition-colors focus:border-[#1675D1] focus:outline-none focus:ring-3 focus:ring-[#1675D1]/15 disabled:bg-[#F5F8FC] disabled:text-[#65758A]',
        className
      )}
      {...props}
    />
  );
}

export function Select({ className, ...props }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn(
        'w-full min-h-[42px] rounded-lg border border-[#E3EAF2] bg-white px-3.5 py-2 text-sm text-[#142A43] transition-colors focus:border-[#1675D1] focus:outline-none focus:ring-3 focus:ring-[#1675D1]/15 disabled:bg-[#F5F8FC] disabled:text-[#65758A]',
        className
      )}
      {...props}
    />
  );
}

export function Textarea({ className, ...props }: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={cn(
        'w-full rounded-lg border border-[#E3EAF2] bg-white px-3.5 py-2.5 text-sm text-[#142A43] placeholder:text-[#65758A]/70 transition-colors focus:border-[#1675D1] focus:outline-none focus:ring-3 focus:ring-[#1675D1]/15 disabled:bg-[#F5F8FC] disabled:text-[#65758A]',
        className
      )}
      {...props}
    />
  );
}
