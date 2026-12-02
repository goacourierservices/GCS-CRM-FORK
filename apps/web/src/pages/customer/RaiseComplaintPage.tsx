import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Paperclip, Send, X } from 'lucide-react';
import { CustomerLayout } from '../../components/Layout';
import { Button, Card, Input, Select, Textarea } from '../../components/ui';
import { ApiError, apiFetch } from '../../lib/api';

interface Subcategory {
  id: string;
  name: string;
}
interface Category {
  id: string;
  name: string;
  subcategories: Subcategory[];
}
interface CountryCode {
  code: string;
  label: string;
}
interface PublicConfig {
  categories: Category[];
  countryCodes: CountryCode[];
  attachments: { maxFiles: number; maxSizeBytes: number };
}

export function RaiseComplaintPage() {
  const navigate = useNavigate();
  const [config, setConfig] = useState<PublicConfig | null>(null);
  const [customerName, setCustomerName] = useState('');
  const [phoneCountryCode, setPhoneCountryCode] = useState('+91');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [trackingNumber, setTrackingNumber] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [subcategoryId, setSubcategoryId] = useState('');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [website, setWebsite] = useState(''); // honeypot
  const [files, setFiles] = useState<File[]>([]);
  const [duplicateTicket, setDuplicateTicket] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  useEffect(() => {
    apiFetch<PublicConfig>('/api/public/config')
      .then((data) => {
        setConfig(data);
        if (data.categories.length > 0) setCategoryId(data.categories[0].id);
      })
      .catch(() => setError('Unable to load complaint categories. Please refresh.'));
  }, []);

  const selectedCategory = config?.categories.find((c) => c.id === categoryId);
  const subcategories = selectedCategory?.subcategories || [];

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files || []);
    const maxFiles = config?.attachments.maxFiles ?? 5;
    const maxBytes = config?.attachments.maxSizeBytes ?? 5 * 1024 * 1024;
    const combined = [...files, ...picked].slice(0, maxFiles);
    const tooLarge = combined.find((f) => f.size > maxBytes);
    if (tooLarge) {
      setError(`File "${tooLarge.name}" exceeds the ${Math.round(maxBytes / (1024 * 1024))} MB limit.`);
      return;
    }
    setError(null);
    setFiles(combined);
  };

  const submitForm = async (confirmDuplicate = false) => {
    setSubmitting(true);
    setError(null);
    setFieldErrors({});

    try {
      const formData = new FormData();
      formData.append('customerName', customerName);
      formData.append('phoneCountryCode', phoneCountryCode);
      formData.append('phone', phone);
      formData.append('email', email);
      if (trackingNumber.trim()) formData.append('trackingNumber', trackingNumber.trim());
      formData.append('categoryId', categoryId);
      if (subcategoryId) formData.append('subcategoryId', subcategoryId);
      formData.append('subject', subject);
      formData.append('description', description);
      if (website) formData.append('website', website);
      if (confirmDuplicate) formData.append('confirmDuplicate', 'true');
      for (const f of files) formData.append('attachments', f);

      const res = await apiFetch<{
        ticketId: string;
        ticketNumber: string;
        createdAt: string;
        createdAtIST: string;
      }>('/api/public/tickets', {
        method: 'POST',
        body: formData,
      });

      navigate('/confirmation', { state: { ...res, customerEmail: email, subject } });
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === 'POTENTIAL_DUPLICATE') {
          setDuplicateTicket(String(err.data?.duplicateTicketNumber || ''));
        }
        setError(err.message);
        if (err.data?.fieldErrors) {
          setFieldErrors(err.data.fieldErrors as Record<string, string[]>);
        }
      } else {
        setError('Unable to submit complaint right now. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <CustomerLayout>
      <div className="max-w-3xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-[#0f2942]">Raise a Complaint</h1>
          <p className="text-sm text-slate-600 mt-1">
            No account needed. Complete the details below and receive an instant ticket number.
          </p>
        </div>

        <Card className="p-6 md:p-8">
          <form
            className="space-y-5"
            onSubmit={(e) => {
              e.preventDefault();
              submitForm(false);
            }}
          >
            {/* Honeypot hidden field */}
            <input
              type="text"
              name="website"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              tabIndex={-1}
              autoComplete="off"
              className="hidden"
              aria-hidden="true"
            />

            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3.5 text-sm text-red-800 space-y-2">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
                  <span>{error}</span>
                </div>
                {duplicateTicket && (
                  <div className="pt-1">
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => submitForm(true)}
                      disabled={submitting}
                    >
                      Submit Anyway as a Separate Issue
                    </Button>
                  </div>
                )}
              </div>
            )}

            <div className="grid md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Customer Name <span className="text-red-600">*</span>
                </label>
                <Input
                  required
                  minLength={2}
                  maxLength={100}
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Full name"
                />
                {fieldErrors.customerName && <p className="text-xs text-red-600 mt-1">{fieldErrors.customerName[0]}</p>}
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Email Address <span className="text-red-600">*</span>
                </label>
                <Input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                />
                {fieldErrors.email && <p className="text-xs text-red-600 mt-1">{fieldErrors.email[0]}</p>}
              </div>
            </div>

            <div className="grid md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Mobile Number <span className="text-red-600">*</span>
                </label>
                <div className="flex gap-2">
                  <Select
                    className="w-36 shrink-0"
                    value={phoneCountryCode}
                    onChange={(e) => setPhoneCountryCode(e.target.value)}
                  >
                    {(config?.countryCodes || [{ code: '+91', label: 'India (+91)' }]).map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.label}
                      </option>
                    ))}
                  </Select>
                  <Input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="9823000000"
                  />
                </div>
                {fieldErrors.phone && <p className="text-xs text-red-600 mt-1">{fieldErrors.phone[0]}</p>}
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Shipment Tracking Number <span className="text-slate-400 text-xs">(Optional)</span>
                </label>
                <Input
                  value={trackingNumber}
                  onChange={(e) => setTrackingNumber(e.target.value)}
                  placeholder="e.g., GCS-123456 or AWB number"
                />
              </div>
            </div>

            <div className="grid md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Complaint Category <span className="text-red-600">*</span>
                </label>
                <Select
                  required
                  value={categoryId}
                  onChange={(e) => {
                    setCategoryId(e.target.value);
                    setSubcategoryId('');
                  }}
                >
                  <option value="">Select category...</option>
                  {config?.categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </Select>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Subcategory</label>
                <Select
                  value={subcategoryId}
                  onChange={(e) => setSubcategoryId(e.target.value)}
                  disabled={subcategories.length === 0}
                >
                  <option value="">{subcategories.length ? 'Select subcategory...' : 'None'}</option>
                  {subcategories.map((sub) => (
                    <option key={sub.id} value={sub.id}>
                      {sub.name}
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Complaint Subject <span className="text-red-600">*</span>
              </label>
              <Input
                required
                minLength={4}
                maxLength={200}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Brief summary of the issue"
              />
              {fieldErrors.subject && <p className="text-xs text-red-600 mt-1">{fieldErrors.subject[0]}</p>}
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Complaint Description <span className="text-red-600">*</span>
              </label>
              <Textarea
                required
                rows={5}
                minLength={10}
                maxLength={5000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe what happened, booking branch, dates, and any helpful context (10–5,000 characters)..."
              />
              <div className="text-xs text-slate-400 mt-1 text-right">{description.length} / 5,000</div>
              {fieldErrors.description && <p className="text-xs text-red-600 mt-1">{fieldErrors.description[0]}</p>}
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Supporting Documents <span className="text-slate-400 text-xs">(JPG, PNG, PDF &bull; Max 5 files, 5 MB each)</span>
              </label>
              <label className="flex items-center justify-center gap-2 rounded-lg border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-4 text-sm text-slate-600 hover:border-[#0f2942] cursor-pointer">
                <Paperclip className="w-4 h-4" />
                <span>Attach receipt, POD, or parcel photo</span>
                <input
                  type="file"
                  multiple
                  accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
                  className="hidden"
                  onChange={handleFileChange}
                />
              </label>
              {files.length > 0 && (
                <ul className="mt-2 space-y-1">
                  {files.map((f, idx) => (
                    <li
                      key={`${f.name}-${idx}`}
                      className="flex items-center justify-between rounded-md bg-slate-100 px-3 py-1.5 text-xs"
                    >
                      <span>
                        {f.name} ({Math.round(f.size / 1024)} KB)
                      </span>
                      <button
                        type="button"
                        onClick={() => setFiles(files.filter((_, i) => i !== idx))}
                        className="text-slate-500 hover:text-red-600 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="pt-2 flex justify-end">
              <Button type="submit" variant="secondary" size="lg" disabled={submitting}>
                <Send className="w-4 h-4" />
                {submitting ? 'Registering Complaint...' : 'Submit Complaint'}
              </Button>
            </div>
          </form>
        </Card>
      </div>
    </CustomerLayout>
  );
}
