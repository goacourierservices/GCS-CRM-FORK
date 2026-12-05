import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  Clock,
  CreditCard,
  FileText,
  HelpCircle,
  MapPin,
  Package,
  Plus,
  Search,
  Send,
  X,
} from 'lucide-react';
import { CustomerLayout } from '../../components/Layout';
import { GcsBrandLogo } from '../../components/GcsBrandMark';
import { Button, Input, Select, Textarea, cn } from '../../components/ui';
import { ApiError, apiFetch } from '../../lib/api';
import supportCoastlineImg from '../../assets/images/gcs_support_coastline.jpg';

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
  branding?: {
    supportEmail?: string;
    supportPhone?: string;
  };
  categories: Category[];
  countryCodes: CountryCode[];
  attachments: { maxFiles: number; maxSizeBytes: number };
}

const WIZARD_STEPS = [
  { num: 1, label: 'Your details' },
  { num: 2, label: 'Type of issue' },
  { num: 3, label: 'What happened' },
  { num: 4, label: 'Review and send' },
] as const;

function getCategoryIcon(name: string) {
  const lower = name.toLowerCase();
  if (lower.includes('delay') || lower.includes('late')) return Clock;
  if (lower.includes('damag') || lower.includes('broken')) return Package;
  if (lower.includes('lost') || lower.includes('miss')) return Search;
  if (lower.includes('address') || lower.includes('wrong') || lower.includes('delivery')) return MapPin;
  if (lower.includes('bill') || lower.includes('cod') || lower.includes('payment') || lower.includes('refund')) {
    return CreditCard;
  }
  return HelpCircle;
}

export function RaiseComplaintPage() {
  const navigate = useNavigate();
  const [config, setConfig] = useState<PublicConfig | null>(null);
  const [stepNum, setStepNum] = useState<1 | 2 | 3 | 4>(1);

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

  const filePreviews = useMemo(
    () =>
      files.map((file) => ({
        file,
        isImage: file.type.startsWith('image/') || /\.(jpe?g|png)$/i.test(file.name),
        url: file.type.startsWith('image/') ? URL.createObjectURL(file) : null,
      })),
    [files]
  );

  useEffect(() => {
    return () => {
      filePreviews.forEach((p) => {
        if (p.url) URL.revokeObjectURL(p.url);
      });
    };
  }, [filePreviews]);

  const selectedCategory = config?.categories.find((c) => c.id === categoryId);
  const subcategories = selectedCategory?.subcategories || [];
  const selectedSubcategory = subcategories.find((s) => s.id === subcategoryId);
  const maxFiles = config?.attachments.maxFiles ?? 5;
  const maxMb = Math.round((config?.attachments.maxSizeBytes ?? 5 * 1024 * 1024) / (1024 * 1024));
  const supportPhone =
    config?.branding?.supportPhone && config.branding.supportPhone !== '+91 832 270 0000'
      ? config.branding.supportPhone
      : '+91 98220 33760';

  const appendFiles = (picked: File[]) => {
    const maxBytes = config?.attachments.maxSizeBytes ?? 5 * 1024 * 1024;
    const combined = [...files, ...picked].slice(0, maxFiles);
    const tooLarge = combined.find((f) => f.size > maxBytes);
    if (tooLarge) {
      setError(`File "${tooLarge.name}" exceeds the ${maxMb} MB limit.`);
      return;
    }
    setError(null);
    setFiles(combined);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    appendFiles(Array.from(e.target.files || []));
  };

  const validateStep1 = () => {
    const nameClean = customerName.trim();
    const digits = phone.replace(/\D/g, '');
    const emailClean = email.trim();
    if (nameClean.length < 2 || nameClean.length > 100) {
      setError('Full name must be between 2 and 100 characters.');
      return false;
    }
    if (digits.length < 7) {
      setError('Please enter a valid mobile number.');
      return false;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailClean)) {
      setError('Please enter a valid email address.');
      return false;
    }
    setError(null);
    return true;
  };

  const validateStep2 = () => {
    if (!categoryId) {
      setError('Please select the type of issue.');
      return false;
    }
    setError(null);
    return true;
  };

  const validateStep3 = () => {
    if (subject.trim().length < 4 || subject.trim().length > 200) {
      setError('Headline must be between 4 and 200 characters.');
      return false;
    }
    if (description.trim().length < 10 || description.trim().length > 5000) {
      setError('Details must be between 10 and 5,000 characters.');
      return false;
    }
    setError(null);
    return true;
  };

  const goToStep = (target: 1 | 2 | 3 | 4) => {
    if (target < stepNum) {
      setError(null);
      setStepNum(target);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (stepNum === 1 && !validateStep1()) return;
    if (target >= 3 && !validateStep2()) return;
    if (target === 4 && !validateStep3()) return;
    setStepNum(target);
    window.scrollTo({ top: 0, behavior: 'smooth' });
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
    <CustomerLayout hideChrome>
      <div className="min-h-screen flex flex-col lg:flex-row bg-white overflow-x-clip">
        {/* Left Deep Navy Coastal Sidebar (Pages 4-6) */}
        <aside className="relative lg:w-[290px] xl:w-[310px] shrink-0 lg:sticky lg:top-0 lg:h-screen lg:self-start bg-[#072E66] text-white flex flex-col justify-between p-5 sm:p-6 lg:p-7 overflow-y-auto overflow-x-hidden">
          <div className="absolute inset-0 pointer-events-none select-none">
            <img
              src={supportCoastlineImg}
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-center opacity-25"
            />
            <div
              className="absolute inset-0 bg-gradient-to-b from-[#072E66]/90 via-[#072E66]/85 to-[#062450]/95"
              aria-hidden="true"
            />
          </div>

          <div className="relative z-10 space-y-6">
            <Link to="/" className="inline-block">
              <GcsBrandLogo variant="pill" />
            </Link>

            <div className="space-y-2">
              <h1 className="font-display font-extrabold text-xl sm:text-2xl tracking-tight leading-tight">
                Let&apos;s sort this out.
              </h1>
              <p className="text-xs text-sky-100/90 leading-relaxed max-w-xs">
                Four quick steps. You can go back at any time and nothing is sent until the last one.
              </p>
            </div>

            {/* 4-Step Vertical Progress Rail */}
            <ol className="hidden lg:block space-y-4 relative before:absolute before:left-[13px] before:top-4 before:bottom-4 before:w-px before:bg-white/25">
              {WIZARD_STEPS.map((s) => {
                const isDone = s.num < stepNum;
                const isCurrent = s.num === stepNum;
                return (
                  <li key={s.num} className="relative flex items-center gap-3">
                    <button
                      type="button"
                      disabled={s.num > stepNum}
                      onClick={() => goToStep(s.num)}
                      className={cn(
                        'flex items-center gap-3 text-left transition-opacity',
                        s.num <= stepNum ? 'cursor-pointer' : 'cursor-default opacity-60'
                      )}
                    >
                      <span
                        className={cn(
                          'w-7 h-7 rounded-full text-[11px] font-bold font-mono tabular-nums flex items-center justify-center shrink-0 transition-colors',
                          isDone
                            ? 'bg-white text-[#072E66]'
                            : isCurrent
                              ? 'bg-[#D83A12] text-white ring-3 ring-[#D83A12]/25'
                              : 'border border-white/40 bg-[#072E66] text-white/80'
                        )}
                      >
                        {isDone ? <Check className="w-3.5 h-3.5 stroke-[2.5]" /> : s.num}
                      </span>
                      <span
                        className={cn(
                          'text-[13px]',
                          isCurrent ? 'font-bold text-white' : isDone ? 'font-semibold text-sky-100' : 'text-sky-200/80'
                        )}
                      >
                        {s.label}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>

          <div className="relative z-10 hidden lg:block pt-6 text-xs text-sky-200/90 space-y-0.5">
            <div>
              Prefer to talk? Call{' '}
              <a
                href={`tel:${supportPhone.replace(/\s+/g, '')}`}
                className="font-bold text-white hover:underline tabular-nums"
              >
                {supportPhone}
              </a>
            </div>
            <div className="text-sky-200/75 text-[11px]">Mon to Sat, 9:30 AM to 6:30 PM IST</div>
          </div>
        </aside>

        {/* Right Wizard Workspace */}
        <main className="flex-1 flex flex-col min-w-0 bg-white">
          {/* Top Progress Bar Header */}
          <div className="max-w-3xl w-full mx-auto px-5 sm:px-8 pt-5 space-y-2.5">
            <div className="flex items-center justify-between text-xs font-semibold text-[#5C7089]">
              <span className="tabular-nums">Step {stepNum} of 4</span>
              <Link to="/" className="hover:text-[#0B4A99] transition-colors">
                Cancel
              </Link>
            </div>
            <div className="h-1.5 w-full rounded-full bg-[#E6EEF8] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#D83A12] transition-all duration-300"
                style={{ width: `${(stepNum / 4) * 100}%` }}
              />
            </div>
          </div>

          {/* Step Body */}
          <div className="flex-1 max-w-3xl w-full mx-auto px-5 sm:px-8 py-5 sm:py-6 flex flex-col justify-between">
            <div className="space-y-5 animate-gcs-enter">
              {/* Honeypot */}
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
                <div className="rounded-xl border border-[#F4C4B2] bg-[#FEF1EC] p-4 text-sm text-[#9E1724] space-y-2.5">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-[#D83A12]" />
                    <span>{error}</span>
                  </div>
                  {duplicateTicket && (
                    <div>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => submitForm(true)}
                        disabled={submitting}
                      >
                        Submit anyway as a separate issue
                      </Button>
                    </div>
                  )}
                </div>
              )}

              {/* STEP 1: Your details */}
              {stepNum === 1 && (
                <div className="space-y-4">
                  <div>
                    <h2 className="font-display font-extrabold text-xl sm:text-2xl text-[#0B4A99] tracking-tight">
                      Who are we helping?
                    </h2>
                    <p className="text-xs sm:text-sm text-[#5C7089] mt-1">
                      We will send your ticket number and every update here.
                    </p>
                  </div>

                  <div className="space-y-4 max-w-lg">
                    <div>
                      <label htmlFor="customerName" className="block text-xs font-bold text-[#0B4A99] mb-1.5">
                        Full name
                      </label>
                      <Input
                        id="customerName"
                        required
                        minLength={2}
                        maxLength={100}
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        placeholder="As on the consignment slip"
                      />
                      {fieldErrors.customerName && (
                        <p className="text-xs text-[#D83A12] mt-1">{fieldErrors.customerName[0]}</p>
                      )}
                    </div>

                    <div>
                      <label htmlFor="phone" className="block text-xs font-bold text-[#0B4A99] mb-1.5">
                        Mobile number
                      </label>
                      <div className="flex gap-2.5">
                        <Select
                          aria-label="Country code"
                          value={phoneCountryCode}
                          onChange={(e) => setPhoneCountryCode(e.target.value)}
                          className="w-28 shrink-0 font-mono"
                        >
                          {(config?.countryCodes || [{ code: '+91', label: '+91' }]).map((c) => (
                            <option key={c.code} value={c.code}>
                              {c.code}
                            </option>
                          ))}
                        </Select>
                        <Input
                          id="phone"
                          type="tel"
                          required
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="98220 00000"
                          className="flex-1 tabular-nums"
                        />
                      </div>
                      <p className="text-[11px] text-[#5C7089] mt-1.5">
                        We use this to verify you with a one-time code when you track.
                      </p>
                      {fieldErrors.phone && <p className="text-xs text-[#D83A12] mt-1">{fieldErrors.phone[0]}</p>}
                    </div>

                    <div>
                      <label htmlFor="email" className="block text-xs font-bold text-[#0B4A99] mb-1.5">
                        Email
                      </label>
                      <Input
                        id="email"
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@example.com"
                      />
                      {fieldErrors.email && <p className="text-xs text-[#D83A12] mt-1">{fieldErrors.email[0]}</p>}
                    </div>
                  </div>
                </div>
              )}

              {/* STEP 2: Type of issue */}
              {stepNum === 2 && (
                <div className="space-y-4">
                  <div>
                    <h2 className="font-display font-extrabold text-xl sm:text-2xl text-[#0B4A99] tracking-tight">
                      What kind of issue is it?
                    </h2>
                    <p className="text-xs sm:text-sm text-[#5C7089] mt-1">
                      Pick the closest match. This sends it to the right team first time.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {(config?.categories || []).map((cat) => {
                      const Icon = getCategoryIcon(cat.name);
                      const active = cat.id === categoryId;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => {
                            setCategoryId(cat.id);
                            setSubcategoryId('');
                          }}
                          className={cn(
                            'relative rounded-xl border p-3.5 text-left transition-all cursor-pointer space-y-2.5',
                            active
                              ? 'border-[#D83A12] bg-[#EAF3FC]/75 ring-1 ring-[#D83A12]'
                              : 'border-[#C8DAEE] bg-white hover:border-[#0B5ED7] hover:bg-[#F7FAFE]'
                          )}
                        >
                          <div className="flex items-start justify-between">
                            <span
                              className={cn(
                                'w-7 h-7 rounded-full border flex items-center justify-center',
                                active
                                  ? 'border-[#0B4A99] text-[#0B4A99] bg-white'
                                  : 'border-[#0B4A99]/40 text-[#0B4A99] bg-white'
                              )}
                            >
                              <Icon className="w-3.5 h-3.5" />
                            </span>
                            {active && (
                              <span className="w-4 h-4 rounded-full bg-[#0B4A99] text-white flex items-center justify-center">
                                <Check className="w-2.5 h-2.5 stroke-[3]" />
                              </span>
                            )}
                          </div>
                          <div className="font-display font-bold text-[13px] text-[#0B4A99] leading-snug">{cat.name}</div>
                        </button>
                      );
                    })}
                  </div>

                  {subcategories.length > 0 && (
                    <div className="space-y-2.5 pt-2">
                      <div className="text-xs font-bold text-[#0B4A99]">More specifically</div>
                      <div className="flex flex-wrap gap-2">
                        {subcategories.map((sub) => {
                          const selected = sub.id === subcategoryId;
                          return (
                            <button
                              key={sub.id}
                              type="button"
                              onClick={() => setSubcategoryId(selected ? '' : sub.id)}
                              className={cn(
                                'rounded-full border px-4 py-1.5 text-xs font-semibold transition-colors cursor-pointer',
                                selected
                                  ? 'bg-[#0B4A99] border-[#0B4A99] text-white'
                                  : 'bg-white border-[#C8DAEE] text-[#0B4A99] hover:border-[#0B5ED7]'
                              )}
                            >
                              {sub.name}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* STEP 3: What happened */}
              {stepNum === 3 && (
                <div className="space-y-4">
                  <div>
                    <h2 className="font-display font-extrabold text-xl sm:text-2xl text-[#0B4A99] tracking-tight">
                      Tell us what happened
                    </h2>
                    <p className="text-xs sm:text-sm text-[#5C7089] mt-1">
                      Short and specific is best. You can add photos if they help.
                    </p>
                  </div>

                  <div className="space-y-4">
                    <div>
                      <label htmlFor="trackingNumber" className="block text-xs font-bold text-[#0B4A99] mb-1.5">
                        Tracking number <span className="font-normal text-[#5C7089]">&middot; optional but speeds things up</span>
                      </label>
                      <Input
                        id="trackingNumber"
                        value={trackingNumber}
                        onChange={(e) => setTrackingNumber(e.target.value)}
                        placeholder="e.g., GCS8841207 or AWB docket number"
                        className="font-mono"
                      />
                    </div>

                    <div>
                      <label htmlFor="subject" className="block text-xs font-bold text-[#0B4A99] mb-1.5">
                        Headline
                      </label>
                      <Input
                        id="subject"
                        required
                        minLength={4}
                        maxLength={200}
                        value={subject}
                        onChange={(e) => setSubject(e.target.value)}
                        placeholder="e.g., Parcel stuck at Margao hub since Monday"
                      />
                      {fieldErrors.subject && <p className="text-xs text-[#D83A12] mt-1">{fieldErrors.subject[0]}</p>}
                    </div>

                    <div>
                      <label htmlFor="description" className="block text-xs font-bold text-[#0B4A99] mb-1.5">
                        Details
                      </label>
                      <Textarea
                        id="description"
                        required
                        rows={4}
                        minLength={10}
                        maxLength={5000}
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        placeholder="What happened, when, booking branch, and what you have tried..."
                      />
                      <div className="mt-1 flex items-center justify-between text-[11px] text-[#5C7089]">
                        <span>What happened, when, and what you have tried.</span>
                        <span className="font-mono tabular-nums">{description.length} / 5000</span>
                      </div>
                      {fieldErrors.description && (
                        <p className="text-xs text-[#D83A12] mt-1">{fieldErrors.description[0]}</p>
                      )}
                    </div>

                    <div>
                      <div className="text-xs font-bold text-[#0B4A99] mb-2">
                        Photos or documents <span className="font-normal text-[#5C7089]">&middot; optional</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-3">
                        {filePreviews.map((item, idx) => (
                          <div
                            key={`${item.file.name}-${idx}`}
                            className="relative w-24 h-24 rounded-xl border border-[#C8DAEE] bg-[#EAF3FC]/60 overflow-hidden flex flex-col items-center justify-center p-2"
                          >
                            {item.url ? (
                              <img
                                src={item.url}
                                alt={item.file.name}
                                className="w-full h-14 object-cover rounded-lg"
                              />
                            ) : (
                              <FileText className="w-7 h-7 text-[#0B4A99]" />
                            )}
                            <span className="text-[10px] font-medium text-[#0B4A99] truncate w-full text-center mt-1">
                              {item.file.name}
                            </span>
                            <button
                              type="button"
                              onClick={() => setFiles(files.filter((_, i) => i !== idx))}
                              aria-label={`Remove ${item.file.name}`}
                              className="absolute top-1 right-1 w-5 h-5 rounded-full bg-[#072E66] text-white flex items-center justify-center hover:bg-[#D83A12] cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        ))}

                        {files.length < maxFiles && (
                          <label className="w-24 h-24 rounded-xl border border-dashed border-[#9DBCE0] hover:border-[#0B5ED7] hover:bg-[#F5F9FF] flex flex-col items-center justify-center gap-1 text-center cursor-pointer transition-colors p-2">
                            <Plus className="w-5 h-5 text-[#0B4A99]" />
                            <span className="text-[11px] font-semibold text-[#0B4A99]">Add file</span>
                            <input
                              type="file"
                              multiple
                              accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
                              className="hidden"
                              onChange={handleFileChange}
                            />
                          </label>
                        )}

                        <div className="text-[11px] text-[#5C7089] leading-relaxed">
                          Up to {maxFiles} files, {maxMb} MB each.
                          <br />
                          JPG, PNG or PDF.
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* STEP 4: Review and send */}
              {stepNum === 4 && (
                <div className="space-y-4">
                  <div>
                    <h2 className="font-display font-extrabold text-xl sm:text-2xl text-[#0B4A99] tracking-tight">
                      Review and send
                    </h2>
                    <p className="text-xs sm:text-sm text-[#5C7089] mt-1">
                      Check everything looks right. Nothing is submitted until you click Submit ticket.
                    </p>
                  </div>

                  <div className="space-y-3">
                    <div className="rounded-xl border border-[#C8DAEE] bg-[#F7FAFE] p-4 space-y-2.5 text-[13px]">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-[#5C7089]">Your details</span>
                        <button
                          type="button"
                          onClick={() => goToStep(1)}
                          className="text-xs font-semibold text-[#0B5ED7] hover:underline cursor-pointer"
                        >
                          Edit
                        </button>
                      </div>
                      <div className="grid sm:grid-cols-3 gap-2.5 text-xs">
                        <div>
                          <span className="text-[#5C7089] block">Name</span>
                          <strong className="text-[#072E66]">{customerName}</strong>
                        </div>
                        <div>
                          <span className="text-[#5C7089] block">Mobile</span>
                          <strong className="font-mono text-[#072E66] tabular-nums">
                            {phoneCountryCode} {phone}
                          </strong>
                        </div>
                        <div>
                          <span className="text-[#5C7089] block">Email</span>
                          <strong className="text-[#072E66] break-all">{email}</strong>
                        </div>
                      </div>
                    </div>

                    <div className="rounded-xl border border-[#C8DAEE] bg-[#F7FAFE] p-4 space-y-2.5 text-[13px]">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-[#5C7089]">
                          Issue &amp; details
                        </span>
                        <button
                          type="button"
                          onClick={() => goToStep(3)}
                          className="text-xs font-semibold text-[#0B5ED7] hover:underline cursor-pointer"
                        >
                          Edit
                        </button>
                      </div>
                      <div className="grid sm:grid-cols-2 gap-2.5 text-xs">
                        <div>
                          <span className="text-[#5C7089] block">Category</span>
                          <strong className="text-[#072E66]">
                            {selectedCategory?.name || '—'}
                            {selectedSubcategory ? ` — ${selectedSubcategory.name}` : ''}
                          </strong>
                        </div>
                        <div>
                          <span className="text-[#5C7089] block">Tracking number</span>
                          <strong className="font-mono text-[#072E66]">
                            {trackingNumber.trim() || 'Not provided'}
                          </strong>
                        </div>
                      </div>
                      <div className="pt-2 border-t border-[#E3EAF2] space-y-1">
                        <div className="text-xs font-semibold text-[#5C7089]">Headline</div>
                        <div className="font-bold text-[#072E66]">{subject}</div>
                        <div className="text-xs font-semibold text-[#5C7089] pt-1">Details</div>
                        <p className="text-[13px] text-[#142A43] whitespace-pre-wrap leading-relaxed">{description}</p>
                        {files.length > 0 && (
                          <div className="text-xs text-[#5C7089] pt-1">
                            Attachments: <strong className="text-[#072E66]">{files.map((f) => f.name).join(', ')}</strong>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Bottom Step Controls */}
            <div className="pt-5 mt-5 border-t border-[#E3EAF2] flex items-center justify-between gap-4">
              {stepNum === 1 ? (
                <span className="text-xs text-[#5C7089]">About 30 seconds</span>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  size="md"
                  className="rounded-full"
                  onClick={() => goToStep((stepNum - 1) as 1 | 2 | 3)}
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back</span>
                </Button>
              )}

              {stepNum < 4 ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  className="rounded-full px-6"
                  onClick={() => goToStep((stepNum + 1) as 2 | 3 | 4)}
                >
                  <span>{stepNum === 3 ? 'Review' : 'Continue'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  disabled={submitting}
                  onClick={() => submitForm(false)}
                  className="rounded-full px-6"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{submitting ? 'Submitting...' : 'Submit ticket'}</span>
                </Button>
              )}
            </div>
          </div>
        </main>
      </div>
    </CustomerLayout>
  );
}
