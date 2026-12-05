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
  variant?: 'primary' | 'secondary' | 'accent' | 'success' | 'outline' | 'danger' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
}) {
  const variants = {
    primary:
      'bg-[#0B4A99] text-white hover:bg-[#083A7A] border border-[#0B4A99] shadow-2xs active:translate-y-px',
    secondary:
      'bg-[#D83A12] text-white hover:bg-[#BC300D] border border-[#D83A12] shadow-2xs active:translate-y-px',
    accent:
      'bg-[#0B5ED7] text-white hover:bg-[#094DB5] border border-[#0B5ED7] shadow-2xs active:translate-y-px',
    success:
      'bg-[#159B69] text-white hover:bg-[#117E55] border border-[#159B69] shadow-2xs active:translate-y-px',
    outline:
      'border border-[#C8DAEE] bg-white text-[#0B4A99] hover:bg-[#F4F8FD] hover:border-[#0B5ED7]',
    danger: 'bg-[#D83A12] text-white hover:bg-[#BC300D] border border-[#D83A12]',
    ghost: 'text-[#5C7089] hover:bg-[#EAF3FC]/70 hover:text-[#0B4A99] border border-transparent',
  };
  const sizes = {
    sm: 'px-2.5 py-1 text-xs min-h-[30px]',
    md: 'px-3.5 py-1.5 text-[13px] min-h-[34px]',
    lg: 'px-5 py-2 text-[13px] min-h-[38px]',
  };
  return (
    <button
      className={cn(
        'inline-flex items-center justify-center gap-1.5 rounded-lg font-semibold whitespace-nowrap shrink-0 transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B5ED7] focus-visible:ring-offset-1 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer',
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
        'rounded-xl border border-[#C8DAEE] bg-white shadow-[0_1px_3px_rgba(11,46,102,0.04)]',
        className
      )}
      {...props}
    />
  );
}

const STATUS_STYLES: Record<string, { badge: string; label: string; friendlyLabel: string }> = {
  NEW: {
    badge: 'bg-[#EAF3FC] text-[#0B4A99] border-[#C5DCF5]',
    label: 'New',
    friendlyLabel: 'Submitted',
  },
  ASSIGNED: {
    badge: 'bg-[#EEF2FF] text-[#2B3D8F] border-[#D5DDFB]',
    label: 'Assigned',
    friendlyLabel: 'Assigned',
  },
  IN_PROGRESS: {
    badge: 'bg-[#FEF1EC] text-[#B93815] border-[#F4C4B2]',
    label: 'In progress',
    friendlyLabel: 'In progress',
  },
  AWAITING_CUSTOMER: {
    badge: 'bg-[#F3EEFE] text-[#5B2E91] border-[#DECFF9]',
    label: 'Awaiting customer',
    friendlyLabel: 'Awaiting customer',
  },
  AWAITING_PARTNER: {
    badge: 'bg-[#FFF3E6] text-[#9E4710] border-[#F6D3B8]',
    label: 'Awaiting partner',
    friendlyLabel: 'Awaiting partner',
  },
  ESCALATED: {
    badge: 'bg-[#FDECEF] text-[#9E1724] border-[#F6C4CC]',
    label: 'Escalated',
    friendlyLabel: 'Escalated',
  },
  RESOLVED: {
    badge: 'bg-[#E9F8F1] text-[#0E6E4A] border-[#BCE6D3]',
    label: 'Resolved',
    friendlyLabel: 'Resolved',
  },
  CLOSED: {
    badge: 'bg-[#F1F5F9] text-[#475569] border-[#CBD5E1]',
    label: 'Closed',
    friendlyLabel: 'Closed',
  },
  REOPENED: {
    badge: 'bg-[#FDECEF] text-[#9E1724] border-[#F6C4CC]',
    label: 'Reopened',
    friendlyLabel: 'Reopened',
  },
};

const PRIORITY_STYLES: Record<string, { badge: string; label: string }> = {
  URGENT: { badge: 'bg-[#D83A12] text-white border border-[#D83A12]', label: 'Urgent' },
  HIGH: { badge: 'bg-[#FEF1EC] text-[#B93815] border border-[#F4C4B2]', label: 'High' },
  NORMAL: { badge: 'bg-[#F1F5F9] text-[#334E68] border border-[#D6E3F2]', label: 'Normal' },
  LOW: { badge: 'bg-[#F8FAFC] text-[#5C7089] border border-[#E3EAF2]', label: 'Low' },
};

export function StatusBadge({ status, friendly }: { status: string; friendly?: boolean }) {
  const style = STATUS_STYLES[status] || {
    badge: 'bg-[#F5F8FC] text-[#142A43] border-[#D6E3F2]',
    label: status.replaceAll('_', ' '),
    friendlyLabel: status.replaceAll('_', ' '),
  };
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-md border px-2 py-0.5 text-[10.5px] font-semibold tracking-tight whitespace-nowrap shrink-0',
        style.badge
      )}
    >
      {friendly ? style.friendlyLabel : style.label}
    </span>
  );
}

export function PriorityBadge({ priority }: { priority: string }) {
  const style = PRIORITY_STYLES[priority] || {
    badge: 'bg-[#F5F8FC] text-[#5C7089] border border-[#D6E3F2]',
    label: priority,
  };
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-md px-2 py-0.5 text-[10.5px] font-semibold tracking-tight whitespace-nowrap shrink-0',
        style.badge
      )}
    >
      {style.label}
    </span>
  );
}

export function Input({ className, ...props }: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        'w-full min-w-0 min-h-[36px] rounded-lg border border-[#C8DAEE] bg-white px-3 py-1.5 text-[13px] text-[#142A43] placeholder:text-[#5C7089]/70 transition-colors focus:border-[#0B5ED7] focus:outline-none focus:ring-2 focus:ring-[#0B5ED7]/15 disabled:bg-[#F5F8FC] disabled:text-[#5C7089]',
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
        'w-full min-w-0 min-h-[36px] rounded-lg border border-[#C8DAEE] bg-white px-2.5 py-1.5 text-[13px] text-[#142A43] transition-colors focus:border-[#0B5ED7] focus:outline-none focus:ring-2 focus:ring-[#0B5ED7]/15 disabled:bg-[#F5F8FC] disabled:text-[#5C7089]',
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
        'w-full min-w-0 rounded-lg border border-[#C8DAEE] bg-white px-3 py-2 text-[13px] text-[#142A43] placeholder:text-[#5C7089]/70 transition-colors focus:border-[#0B5ED7] focus:outline-none focus:ring-2 focus:ring-[#0B5ED7]/15 disabled:bg-[#F5F8FC] disabled:text-[#5C7089]',
        className
      )}
      {...props}
    />
  );
}
