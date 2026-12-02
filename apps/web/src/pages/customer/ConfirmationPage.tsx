import { Link, useLocation } from 'react-router-dom';
import { CheckCircle2, Mail, PackageSearch } from 'lucide-react';
import { CustomerLayout } from '../../components/Layout';
import { Button, Card } from '../../components/ui';

export function ConfirmationPage() {
  const location = useLocation();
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
          <p className="text-slate-600">No recent complaint submission found in this browser tab.</p>
          <Link to="/raise-complaint">
            <Button>Raise a Complaint</Button>
          </Link>
        </Card>
      </CustomerLayout>
    );
  }

  return (
    <CustomerLayout>
      <Card className="max-w-2xl mx-auto p-8 space-y-6">
        <div className="flex items-center gap-3 text-emerald-700">
          <CheckCircle2 className="w-10 h-10 shrink-0" />
          <div>
            <h1 className="text-2xl font-bold text-[#0f2942]">Complaint Registered Successfully</h1>
            <p className="text-sm text-slate-600">Please save your unique ticket number for tracking.</p>
          </div>
        </div>

        <div className="rounded-xl bg-slate-50 border border-slate-200 p-5 space-y-3">
          <div className="text-xs uppercase tracking-wider text-slate-500">Ticket Number</div>
          <div className="text-3xl font-mono font-bold text-[#b91c1c]" data-testid="confirmed-ticket-number">
            {state.ticketNumber}
          </div>
          <div className="grid sm:grid-cols-2 gap-3 pt-2 text-sm text-slate-700 border-t border-slate-200">
            <div>
              <span className="text-slate-500">Registered On:</span>{' '}
              <span className="font-medium">{state.createdAtIST || 'Just now'}</span>
            </div>
            <div>
              <span className="text-slate-500">Status:</span> <span className="font-semibold text-blue-700">NEW</span>
            </div>
          </div>
          {state.subject && (
            <div className="text-sm text-slate-700">
              <span className="text-slate-500">Subject:</span> {state.subject}
            </div>
          )}
        </div>

        <div className="flex items-start gap-2.5 text-sm text-slate-600 bg-sky-50 border border-sky-200 rounded-lg p-4">
          <Mail className="w-5 h-5 text-[#0f2942] shrink-0 mt-0.5" />
          <span>
            An acknowledgement email has been queued for <strong>{state.customerEmail}</strong>, and our support team
            has been notified.
          </span>
        </div>

        <div className="flex flex-wrap gap-3 pt-2">
          <Link to={`/track?ticket=${encodeURIComponent(state.ticketNumber)}`}>
            <Button variant="primary">
              <PackageSearch className="w-4 h-4" />
              Track This Ticket
            </Button>
          </Link>
          <Link to="/">
            <Button variant="outline">Back to Home</Button>
          </Link>
        </div>
      </Card>
    </CustomerLayout>
  );
}
