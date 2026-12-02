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
  variant?: 'primary' | 'secondary' | 'outline' | 'danger' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
}) {
  const variants = {
    primary:
      'bg-[#0b2239] text-white hover:bg-[#153659] shadow-xs ring-1 ring-[#0b2239]/10 active:translate-y-px',
    secondary:
      'bg-[#c81e2b] text-white hover:bg-[#a91622] shadow-xs ring-1 ring-[#c81e2b]/20 active:translate-y-px',
    outline:
      'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:border-slate-300 shadow-2xs',
    danger: 'bg-red-600 text-white hover:bg-red-700 shadow-xs',
    ghost: 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
  };
  const sizes = {
    sm: 'px-3 py-1.5 text-xs',
    md: 'px-4 py-2 text-sm',
    lg: 'px-5 py-2.5 text-sm',
  };
  return (
    <button
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition-all duration-150 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer',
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
        'rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)]',
        className
      )}
      {...props}
    />
  );
}

const STATUS_STYLES: Record<string, { badge: string; dot: string }> = {
  NEW: { badge: 'bg-blue-50 text-blue-700 border-blue-200/80', dot: 'bg-blue-500' },
  ASSIGNED: { badge: 'bg-indigo-50 text-indigo-700 border-indigo-200/80', dot: 'bg-indigo-500' },
  IN_PROGRESS: { badge: 'bg-amber-50 text-amber-800 border-amber-200/80', dot: 'bg-amber-500' },
  AWAITING_CUSTOMER: { badge: 'bg-purple-50 text-purple-700 border-purple-200/80', dot: 'bg-purple-500' },
  AWAITING_PARTNER: { badge: 'bg-orange-50 text-orange-800 border-orange-200/80', dot: 'bg-orange-500' },
  ESCALATED: { badge: 'bg-red-50 text-red-700 border-red-200/80', dot: 'bg-red-600' },
  RESOLVED: { badge: 'bg-emerald-50 text-emerald-700 border-emerald-200/80', dot: 'bg-emerald-500' },
  CLOSED: { badge: 'bg-slate-100 text-slate-600 border-slate-200', dot: 'bg-slate-400' },
  REOPENED: { badge: 'bg-rose-50 text-rose-700 border-rose-200/80', dot: 'bg-rose-500' },
};

const PRIORITY_STYLES: Record<string, string> = {
  URGENT: 'bg-red-600 text-white shadow-2xs',
  HIGH: 'bg-amber-500 text-white shadow-2xs',
  NORMAL: 'bg-sky-50 text-sky-700 border border-sky-200/80',
  LOW: 'bg-slate-100 text-slate-600 border border-slate-200',
};

export function StatusBadge({ status }: { status: string }) {
  const style = STATUS_STYLES[status] || { badge: 'bg-slate-100 text-slate-700 border-slate-200', dot: 'bg-slate-400' };
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-tight whitespace-nowrap',
        style.badge
      )}
    >
      <span className={cn('w-1.5 h-1.5 rounded-full', style.dot)} />
      {status.replaceAll('_', ' ')}
    </span>
  );
}

export function PriorityBadge({ priority }: { priority: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-bold tracking-wide uppercase whitespace-nowrap',
        PRIORITY_STYLES[priority] || 'bg-slate-100 text-slate-700'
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
        'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-[#0b2239] focus:outline-none focus:ring-3 focus:ring-[#0b2239]/10',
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
        'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 transition focus:border-[#0b2239] focus:outline-none focus:ring-3 focus:ring-[#0b2239]/10',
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
        'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-[#0b2239] focus:outline-none focus:ring-3 focus:ring-[#0b2239]/10',
        className
      )}
      {...props}
    />
  );
}
