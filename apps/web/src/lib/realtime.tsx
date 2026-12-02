import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { createRealtimeClient, type RealtimeClient, type SealedLiveQuery } from '@neon/realtime/client';
import { RealtimeProvider, useLiveQuery } from '@neon/realtime-react';
import { apiFetch } from './api';

interface LiveTicketRow {
  id: string;
  ticket_number: string;
  subject: string;
  priority: string;
  status: string;
  sla_breached: boolean;
  branch_id: string | null;
  assigned_to: string | null;
  created_at: string;
  updated_at: string;
}

const RealtimeStatusContext = createContext<{ enabled: boolean }>({ enabled: false });

export function useRealtimeEnabled() {
  return useContext(RealtimeStatusContext).enabled;
}

export function NeonRealtimeShell({ children }: { children: React.ReactNode }) {
  const [client, setClient] = useState<RealtimeClient | null>(() => {
    const envUrl = import.meta.env.VITE_NEON_REALTIME_URL;
    return envUrl ? createRealtimeClient({ url: envUrl }) : null;
  });

  useEffect(() => {
    if (client) return;
    let cancelled = false;
    apiFetch<{ realtimeUrl?: string | null }>('/api/public/config')
      .then((cfg) => {
        if (!cancelled && cfg.realtimeUrl) {
          setClient(createRealtimeClient({ url: cfg.realtimeUrl }));
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [client]);

  if (!client) {
    return <RealtimeStatusContext.Provider value={{ enabled: false }}>{children}</RealtimeStatusContext.Provider>;
  }

  return (
    <RealtimeStatusContext.Provider value={{ enabled: true }}>
      <RealtimeProvider client={client}>{children}</RealtimeProvider>
    </RealtimeStatusContext.Provider>
  );
}

function ActiveLiveSubscriber({
  sealedQuery,
  refreshQuery,
  onTicketsChanged,
  onStatusChange,
}: {
  sealedQuery: SealedLiveQuery<LiveTicketRow>;
  refreshQuery: () => Promise<SealedLiveQuery<LiveTicketRow>>;
  onTicketsChanged: () => void;
  onStatusChange: (status: string) => void;
}) {
  const { status, utils } = useLiveQuery(sealedQuery, { refreshQuery });

  useEffect(() => {
    onStatusChange(status);
  }, [status, onStatusChange]);

  useEffect(() => {
    return utils.onUpdate((update) => {
      if (update.type === 'changes') {
        onTicketsChanged();
      }
    });
  }, [utils, onTicketsChanged]);

  return null;
}

export function StaffLiveSync({ onTicketsChanged }: { onTicketsChanged: () => void }) {
  const enabled = useRealtimeEnabled();
  const [sealed, setSealed] = useState<SealedLiveQuery<LiveTicketRow> | null>(null);
  const [liveStatus, setLiveStatus] = useState<string>('connecting');

  const fetchSealed = useCallback(async (): Promise<SealedLiveQuery<LiveTicketRow>> => {
    const res = await apiFetch<{ enabled: boolean; sealed: SealedLiveQuery<LiveTicketRow> | null }>(
      '/api/staff/realtime/tickets',
      { method: 'POST', authMode: 'staff' }
    );
    if (!res.enabled || !res.sealed) {
      throw new Error('Neon Realtime is disabled');
    }
    return res.sealed;
  }, []);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    fetchSealed()
      .then((q) => {
        if (!cancelled) setSealed(q);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [enabled, fetchSealed]);

  if (!enabled || !sealed) return null;

  return (
    <>
      <ActiveLiveSubscriber
        sealedQuery={sealed}
        refreshQuery={fetchSealed}
        onTicketsChanged={onTicketsChanged}
        onStatusChange={setLiveStatus}
      />
      <span
        className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700"
        title={`Neon Realtime WebSocket status: ${liveStatus}`}
      >
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
        Live Sync
      </span>
    </>
  );
}
