import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Check, CheckCircle2, Copy, Mail, PackageSearch } from 'lucide-react';
import { CustomerLayout } from '../../components/Layout';
import { Button, Card, StatusBadge } from '../../components/ui';

export function ConfirmationPage() {
  const location = useLocation();
  const [copied, setCopied] = useState(false);

  const state = (location.state || {}) as {
    ticketNumber?: string;
    createdAtIST?: string;
    customerEmail?: string;
    subject?: string;
  };

  if (!state.ticketNumber) {
    return (
      <CustomerLayout>
        <Card className="max-w-lg mx-auto p-8 text-center space-y-4">
          <p className="text-sm text-[#5C7089]">No recent complaint submission found in this browser tab.</p>
          <Link to="/raise-complaint">
            <Button variant="secondary" className="rounded-full">
              Raise a ticket
            </Button>
          </Link>
        </Card>
      </CustomerLayout>
    );
  }

  const copyTicket = () => {
    if (!state.ticketNumber) return;
    navigator.clipboard?.writeText(state.ticketNumber).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  return (
    <CustomerLayout>
      <div className="max-w-2xl mx-auto animate-gcs-enter">
        <Card className="p-6 sm:p-8 space-y-6 shadow-[0_12px_30px_rgba(11,46,102,0.08)]">
          <div className="flex items-start gap-4">
            <div className="w-11 h-11 rounded-xl bg-[#E9F8F1] border border-[#BCE6D3] flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-6 h-6 text-[#159B69]" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-extrabold text-[#0B4A99] tracking-tight font-display">
                Complaint registered successfully
              </h1>
              <p className="text-sm text-[#5C7089] mt-1">
                Please save your unique ticket reference number for future tracking and OTP verification.
              </p>
            </div>
          </div>

          <div className="rounded-2xl bg-[#F4F8FD] border border-[#C8DAEE] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-[#5C7089]">Ticket reference number</div>
                <div
                  className="text-2xl sm:text-3xl font-mono font-bold text-[#D83A12] mt-1 tabular-nums"
                  data-testid="confirmed-ticket-number"
                >
                  {state.ticketNumber}
                </div>
              </div>
              <Button type="button" variant="outline" size="sm" onClick={copyTicket}>
                {copied ? <Check className="w-3.5 h-3.5 text-[#159B69]" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy number'}
              </Button>
            </div>

            <div className="grid sm:grid-cols-2 gap-3 pt-3 text-sm text-[#142A43] border-t border-[#D6E3F2]">
              <div>
                <span className="text-xs text-[#5C7089] block">Registered on (IST)</span>
                <span className="font-semibold tabular-nums">{state.createdAtIST || 'Just now'}</span>
              </div>
              <div>
                <span className="text-xs text-[#5C7089] block">Current status</span>
                <div className="mt-0.5">
                  <StatusBadge status="NEW" friendly />
                </div>
              </div>
            </div>

            {state.subject && (
              <div className="pt-3 border-t border-[#D6E3F2] text-sm">
                <span className="text-xs text-[#5C7089] block">Headline</span>
                <span className="font-semibold text-[#0B4A99]">{state.subject}</span>
              </div>
            )}
          </div>

          <div className="flex items-start gap-3 text-sm text-[#0B4A99] bg-[#EAF3FC] border border-[#C5DCF5] rounded-xl p-4">
            <Mail className="w-5 h-5 text-[#0B5ED7] shrink-0 mt-0.5" />
            <span>
              An acknowledgement email has been queued for <strong>{state.customerEmail}</strong>, and our support team
              has been notified.
            </span>
          </div>

          <div className="flex flex-wrap gap-3 pt-1">
            <Link to={`/track?ticket=${encodeURIComponent(state.ticketNumber)}`}>
              <Button variant="secondary" size="lg" className="rounded-full">
                <PackageSearch className="w-4 h-4" />
                Track this ticket
              </Button>
            </Link>
            <Link to="/">
              <Button variant="outline" size="lg" className="rounded-full">
                Back to home
              </Button>
            </Link>
          </div>
        </Card>
      </div>
    </CustomerLayout>
  );
}
