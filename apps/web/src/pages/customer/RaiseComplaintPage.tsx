import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Barcode,
  Bell,
  Check,
  CheckCircle2,
  FileText,
  Headset,
  Info,
  Layers,
  LayoutGrid,
  List,
  Mail,
  Paperclip,
  Phone,
  Search,
  Send,
  ShieldCheck,
  Upload,
  User,
  X,
  Zap,
} from 'lucide-react';
import { CustomerLayout } from '../../components/Layout';
import { Button, Card, Input, Select, Textarea, cn } from '../../components/ui';
import { ApiError, apiFetch } from '../../lib/api';
import heroGoaTruckImg from '../../assets/images/gcs_hero_goa_truck.jpg';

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

export function RaiseComplaintPage() {
  const navigate = useNavigate();
  const [config, setConfig] = useState<PublicConfig | null>(null);
  const [step, setStep] = useState<'form' | 'review'>('form');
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
  const [dragActive, setDragActive] = useState(false);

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
  const selectedSubcategory = subcategories.find((s) => s.id === subcategoryId);
  const maxFiles = config?.attachments.maxFiles ?? 5;
  const maxMb = Math.round((config?.attachments.maxSizeBytes ?? 5 * 1024 * 1024) / (1024 * 1024));
  const supportEmail = config?.branding?.supportEmail || 'support@goacourierservices.com';
  const supportPhone = config?.branding?.supportPhone || '+91 832 270 0000';
  const isPhoneValid = phone.replace(/\D/g, '').length >= 7;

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

  const handleContinueToReview = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!e.currentTarget.reportValidity()) return;
    setError(null);
    setStep('review');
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
      setStep('form');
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

  const formatFileSize = (bytes: number) => {
    if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  };

  return (
    <CustomerLayout fullBleed>
      {/* Full-Bleed Deep Navy Coastal Hero Banner */}
      <section className="relative bg-[#0B1F35] text-white overflow-hidden">
        {/* Left Crimson Diagonal Brand Accent */}
        <svg
          viewBox="0 0 80 180"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="hidden sm:block pointer-events-none select-none absolute left-0 top-0 h-full w-auto opacity-95 z-10"
          aria-hidden="true"
        >
          <path d="M0 0H18L0 115V0Z" fill="#FFFFFF" />
          <path d="M0 0H42L0 165V0Z" fill="#C8202F" />
          <path d="M0 0H26L0 105V0Z" fill="#0B1F35" />
        </svg>

        {/* Feathered Right Coastal Image */}
        <div className="hidden lg:block absolute inset-y-0 right-0 w-[62%] pointer-events-none select-none">
          <img
            src={heroGoaTruckImg}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover object-center"
          />
          <div
            className="absolute inset-0 bg-gradient-to-r from-[#0B1F35] via-[#0B1F35]/85 via-30% to-[#0B1F35]/20"
            aria-hidden="true"
          />
          <div
            className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-[#0B1F35]/80 to-transparent"
            aria-hidden="true"
          />
        </div>

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-16 sm:pt-10 sm:pb-20">
          <div className="max-w-xl space-y-4">
            <h1
              className="font-display font-extrabold tracking-tight text-white leading-tight"
              style={{ fontSize: 'clamp(1.85rem, 3.2vw, 2.5rem)' }}
            >
              Raise a Complaint
            </h1>
            <p className="text-sm sm:text-[15px] text-slate-200 leading-relaxed max-w-lg">
              Report a shipment, delivery, pickup or service issue and get a quick response from our support team.
            </p>

            <div className="pt-2 flex flex-wrap items-center gap-x-6 gap-y-2.5 text-xs font-semibold text-white">
              <div className="inline-flex items-center gap-2">
                <span className="w-7 h-7 rounded-full bg-white/15 border border-white/15 flex items-center justify-center text-[#F5B700]">
                  <Zap className="w-3.5 h-3.5" />
                </span>
                <span>Quick Registration</span>
              </div>
              <div className="inline-flex items-center gap-2">
                <span className="w-7 h-7 rounded-full bg-white/15 border border-white/15 flex items-center justify-center text-[#F5B700]">
                  <Bell className="w-3.5 h-3.5" />
                </span>
                <span>Email Updates</span>
              </div>
              <div className="inline-flex items-center gap-2">
                <span className="w-7 h-7 rounded-full bg-white/15 border border-white/15 flex items-center justify-center text-[#22B573]">
                  <Layers className="w-3.5 h-3.5" />
                </span>
                <span>Track Your Case</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Overlapping Two-Column Content */}
      <div className="relative z-20 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 -mt-9 pb-14">
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          {/* Main Form Card */}
          <Card className="lg:col-span-8 rounded-2xl overflow-hidden shadow-[0_12px_32px_rgba(16,44,73,0.08)]">
            {/* 3-Step Progress Bar */}
            <div className="grid grid-cols-3 border-b border-[#E3EAF2] bg-[#F8FAFD] px-3 sm:px-6">
              <button
                type="button"
                onClick={() => setStep('form')}
                className={cn(
                  'relative py-3.5 px-2 flex items-center justify-center sm:justify-start gap-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap',
                  step === 'form' ? 'text-[#102C49]' : 'text-[#159B69]'
                )}
              >
                <span
                  className={cn(
                    'w-6 h-6 rounded-full text-[11px] font-bold font-mono tabular-nums flex items-center justify-center shrink-0',
                    step === 'form' ? 'bg-[#102C49] text-white' : 'bg-[#159B69] text-white'
                  )}
                >
                  {step === 'review' ? <Check className="w-3.5 h-3.5" /> : '1'}
                </span>
                <span className="truncate">Customer Details</span>
                {step === 'form' && <span className="absolute bottom-0 left-2 right-2 h-0.5 bg-[#102C49]" />}
              </button>

              <button
                type="button"
                onClick={() => setStep('form')}
                className={cn(
                  'relative py-3.5 px-2 flex items-center justify-center sm:justify-start gap-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap',
                  step === 'form' ? 'text-[#102C49]' : 'text-[#159B69]'
                )}
              >
                <span
                  className={cn(
                    'w-6 h-6 rounded-full text-[11px] font-bold font-mono tabular-nums flex items-center justify-center shrink-0',
                    step === 'form'
                      ? 'bg-[#EAF3FC] text-[#102C49] border border-[#C5DCF5]'
                      : 'bg-[#159B69] text-white'
                  )}
                >
                  {step === 'review' ? <Check className="w-3.5 h-3.5" /> : '2'}
                </span>
                <span className="truncate">Shipment &amp; Complaint</span>
              </button>

              <div
                className={cn(
                  'relative py-3.5 px-2 flex items-center justify-center sm:justify-start gap-2 text-xs font-semibold whitespace-nowrap',
                  step === 'review' ? 'text-[#102C49]' : 'text-[#65758A]'
                )}
              >
                <span
                  className={cn(
                    'w-6 h-6 rounded-full text-[11px] font-bold font-mono tabular-nums flex items-center justify-center shrink-0',
                    step === 'review'
                      ? 'bg-[#102C49] text-white'
                      : 'bg-white text-[#65758A] border border-[#E3EAF2]'
                  )}
                >
                  3
                </span>
                <span className="truncate">Review &amp; Submit</span>
                {step === 'review' && <span className="absolute bottom-0 left-2 right-2 h-0.5 bg-[#102C49]" />}
              </div>
            </div>

            <div className="p-5 sm:p-7">
              {error && (
                <div className="mb-6 rounded-xl border border-[#F6C4CC] bg-[#FDECEF] p-4 text-sm text-[#9E1724] space-y-2.5">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-[#C8202F]" />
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
                        Submit Anyway as a Separate Issue
                      </Button>
                    </div>
                  )}
                </div>
              )}

              {step === 'form' ? (
                <form className="space-y-6" onSubmit={handleContinueToReview}>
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

                  {/* Section 1: Customer Contact Information */}
                  <section className="rounded-xl border border-[#E3EAF2] bg-white p-4 sm:p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E3EAF2]">
                      <h2 className="text-sm sm:text-[15px] font-bold text-[#102C49] font-display flex items-center gap-2">
                        <span className="w-7 h-7 rounded-lg bg-[#EAF3FC] text-[#1675D1] flex items-center justify-center shrink-0">
                          <User className="w-4 h-4" />
                        </span>
                        <span>Customer Contact Information</span>
                      </h2>
                      <span className="text-xs text-[#65758A]">Required for OTP verification</span>
                    </div>

                    <div className="grid sm:grid-cols-2 gap-4">
                      <div>
                        <label htmlFor="customerName" className="block text-xs font-semibold text-[#142A43] mb-1.5">
                          Customer Name <span className="text-[#C8202F]">*</span>
                        </label>
                        <div className="relative">
                          <User className="w-4 h-4 text-[#65758A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <Input
                            id="customerName"
                            required
                            minLength={2}
                            maxLength={100}
                            value={customerName}
                            onChange={(e) => setCustomerName(e.target.value)}
                            placeholder="Full name"
                            className="pl-10"
                          />
                        </div>
                        {fieldErrors.customerName && (
                          <p className="text-xs text-[#C8202F] mt-1">{fieldErrors.customerName[0]}</p>
                        )}
                      </div>

                      <div>
                        <label htmlFor="email" className="block text-xs font-semibold text-[#142A43] mb-1.5">
                          Email Address <span className="text-[#C8202F]">*</span>
                        </label>
                        <div className="relative">
                          <Mail className="w-4 h-4 text-[#65758A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <Input
                            id="email"
                            type="email"
                            required
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="you@example.com"
                            className="pl-10"
                          />
                        </div>
                        {fieldErrors.email && <p className="text-xs text-[#C8202F] mt-1">{fieldErrors.email[0]}</p>}
                      </div>
                    </div>

                    <div>
                      <label htmlFor="phone" className="block text-xs font-semibold text-[#142A43] mb-1.5">
                        Mobile Number <span className="text-[#C8202F]">*</span>
                      </label>
                      <div className="flex flex-col sm:flex-row gap-2.5">
                        <div className="relative sm:w-48 shrink-0">
                          <Phone className="w-4 h-4 text-[#65758A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <Select
                            aria-label="Country code"
                            className="pl-10"
                            value={phoneCountryCode}
                            onChange={(e) => setPhoneCountryCode(e.target.value)}
                          >
                            {(config?.countryCodes || [{ code: '+91', label: 'India (+91)' }]).map((c) => (
                              <option key={c.code} value={c.code}>
                                {c.label}
                              </option>
                            ))}
                          </Select>
                        </div>

                        <div className="relative flex-1">
                          <Input
                            id="phone"
                            type="tel"
                            required
                            value={phone}
                            onChange={(e) => setPhone(e.target.value)}
                            placeholder="98230 00000"
                            className="pr-10 tabular-nums"
                          />
                          {isPhoneValid && (
                            <Check className="w-4 h-4 text-[#159B69] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          )}
                        </div>
                      </div>
                      {fieldErrors.phone && <p className="text-xs text-[#C8202F] mt-1">{fieldErrors.phone[0]}</p>}
                    </div>
                  </section>

                  {/* Section 2: Shipment & Complaint Classification */}
                  <section className="rounded-xl border border-[#E3EAF2] bg-white p-4 sm:p-5 space-y-4">
                    <div className="pb-3 border-b border-[#E3EAF2]">
                      <h2 className="text-sm sm:text-[15px] font-bold text-[#102C49] font-display flex items-center gap-2">
                        <span className="w-7 h-7 rounded-lg bg-[#EAF3FC] text-[#1675D1] flex items-center justify-center shrink-0">
                          <FileText className="w-4 h-4" />
                        </span>
                        <span>Shipment &amp; Complaint Classification</span>
                      </h2>
                    </div>

                    <div>
                      <label htmlFor="trackingNumber" className="block text-xs font-semibold text-[#142A43] mb-1.5">
                        Shipment Tracking Number <span className="text-[#1675D1] font-medium">(Optional)</span>
                      </label>
                      <div className="relative">
                        <Barcode className="w-4 h-4 text-[#65758A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <Input
                          id="trackingNumber"
                          value={trackingNumber}
                          onChange={(e) => setTrackingNumber(e.target.value)}
                          placeholder="e.g., GCS-784512365 or AWB docket number"
                          className="pl-10 font-mono"
                        />
                      </div>
                      <p className="text-xs text-[#65758A] mt-1.5">
                        Providing a consignment or AWB number helps our branch team locate manifest records faster.
                      </p>
                    </div>

                    <div className="grid sm:grid-cols-2 gap-4">
                      <div>
                        <label htmlFor="categoryId" className="block text-xs font-semibold text-[#142A43] mb-1.5">
                          Complaint Category <span className="text-[#C8202F]">*</span>
                        </label>
                        <div className="relative">
                          <LayoutGrid className="w-4 h-4 text-[#65758A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <Select
                            id="categoryId"
                            required
                            value={categoryId}
                            onChange={(e) => {
                              setCategoryId(e.target.value);
                              setSubcategoryId('');
                            }}
                            className="pl-10"
                          >
                            <option value="">Select category...</option>
                            {config?.categories.map((cat) => (
                              <option key={cat.id} value={cat.id}>
                                {cat.name}
                              </option>
                            ))}
                          </Select>
                        </div>
                      </div>

                      <div>
                        <label htmlFor="subcategoryId" className="block text-xs font-semibold text-[#142A43] mb-1.5">
                          Subcategory <span className="text-[#C8202F]">*</span>
                        </label>
                        <div className="relative">
                          <List className="w-4 h-4 text-[#65758A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <Select
                            id="subcategoryId"
                            value={subcategoryId}
                            onChange={(e) => setSubcategoryId(e.target.value)}
                            disabled={subcategories.length === 0}
                            className="pl-10"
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
                    </div>

                    <div>
                      <label htmlFor="subject" className="block text-xs font-semibold text-[#142A43] mb-1.5">
                        Complaint Subject <span className="text-[#C8202F]">*</span>
                      </label>
                      <Input
                        id="subject"
                        required
                        minLength={4}
                        maxLength={200}
                        value={subject}
                        onChange={(e) => setSubject(e.target.value)}
                        placeholder="Brief summary of the issue"
                      />
                      {fieldErrors.subject && <p className="text-xs text-[#C8202F] mt-1">{fieldErrors.subject[0]}</p>}
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label htmlFor="description" className="block text-xs font-semibold text-[#142A43]">
                          Complaint Description <span className="text-[#C8202F]">*</span>
                        </label>
                        <span className="text-xs text-[#1675D1] font-mono tabular-nums font-semibold">
                          {description.length} <span className="text-[#65758A] font-normal">/ 5,000</span>
                        </span>
                      </div>
                      <Textarea
                        id="description"
                        required
                        rows={4}
                        minLength={10}
                        maxLength={5000}
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        placeholder="Describe what happened, booking branch, dates, and any helpful context (10–5,000 characters)..."
                      />
                      {fieldErrors.description && (
                        <p className="text-xs text-[#C8202F] mt-1">{fieldErrors.description[0]}</p>
                      )}
                    </div>

                    <div>
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-[#142A43] mb-2">
                        <Paperclip className="w-3.5 h-3.5 text-[#65758A]" />
                        <span>Supporting Documents</span>
                      </div>

                      <div className="grid sm:grid-cols-12 gap-3 items-stretch">
                        <label
                          onDragOver={(e) => {
                            e.preventDefault();
                            setDragActive(true);
                          }}
                          onDragLeave={() => setDragActive(false)}
                          onDrop={(e) => {
                            e.preventDefault();
                            setDragActive(false);
                            appendFiles(Array.from(e.dataTransfer.files || []));
                          }}
                          className={cn(
                            'flex items-center gap-3.5 rounded-xl border border-dashed px-4 py-3.5 transition-colors cursor-pointer',
                            files.length > 0 ? 'sm:col-span-7' : 'sm:col-span-12',
                            dragActive
                              ? 'border-[#1675D1] bg-[#EAF3FC]'
                              : 'border-[#9CC3EB] bg-[#F5F9FF] hover:border-[#1675D1] hover:bg-[#EAF3FC]/70'
                          )}
                        >
                          <div className="w-10 h-10 rounded-full bg-white border border-[#DCE8F6] flex items-center justify-center text-[#1675D1] shrink-0">
                            <Upload className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-[#102C49]">
                              Drag &amp; drop files here or click to upload
                            </div>
                            <div className="text-[11px] text-[#65758A] mt-0.5">
                              JPG, PNG, PDF &middot; Max {maxFiles} files, {maxMb} MB each
                            </div>
                          </div>
                          <input
                            type="file"
                            multiple
                            accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
                            className="hidden"
                            onChange={handleFileChange}
                          />
                        </label>

                        {files.length > 0 && (
                          <div className="sm:col-span-5 space-y-2">
                            {files.map((f, idx) => {
                              const isPdf = f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf');
                              return (
                                <div
                                  key={`${f.name}-${idx}`}
                                  className="flex items-center justify-between gap-2 rounded-xl border border-[#E3EAF2] bg-white px-3 py-2.5 text-xs"
                                >
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <span
                                      className={cn(
                                        'px-1.5 py-0.5 rounded text-[10px] font-bold font-mono shrink-0',
                                        isPdf ? 'bg-[#C8202F] text-white' : 'bg-[#1675D1] text-white'
                                      )}
                                    >
                                      {isPdf ? 'PDF' : 'IMG'}
                                    </span>
                                    <div className="min-w-0">
                                      <div className="font-semibold text-[#102C49] truncate">{f.name}</div>
                                      <div className="text-[11px] text-[#65758A] font-mono tabular-nums">
                                        {formatFileSize(f.size)}
                                      </div>
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => setFiles(files.filter((_, i) => i !== idx))}
                                    aria-label={`Remove ${f.name}`}
                                    className="p-1 text-[#65758A] hover:text-[#C8202F] transition-colors cursor-pointer shrink-0"
                                  >
                                    <X className="w-4 h-4" />
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  </section>

                  <div className="pt-2 flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3">
                    <p className="text-xs text-[#65758A] flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#159B69]" />
                      <span>
                        Fields marked <span className="text-[#C8202F] font-semibold">*</span> are required.
                      </span>
                    </p>
                    <Button type="submit" variant="secondary" size="lg" className="w-full sm:w-auto px-7">
                      <Send className="w-4 h-4" />
                      Continue to Review
                      <ArrowRight className="w-4 h-4" />
                    </Button>
                  </div>
                </form>
              ) : (
                /* Step 3: Review & Submit */
                <div className="space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E3EAF2]">
                    <div>
                      <h2 className="text-base font-bold text-[#102C49] font-display">
                        Review Complaint Details Before Submitting
                      </h2>
                      <p className="text-xs text-[#65758A] mt-0.5">
                        Verify your contact details for OTP tracking and confirm your shipment description.
                      </p>
                    </div>
                    <Button type="button" variant="outline" size="sm" onClick={() => setStep('form')}>
                      <ArrowLeft className="w-3.5 h-3.5" />
                      Edit Details
                    </Button>
                  </div>

                  <div className="grid sm:grid-cols-2 gap-4 text-xs">
                    <div className="rounded-xl border border-[#E3EAF2] bg-[#F5F8FC]/70 p-4 space-y-2">
                      <div className="font-bold text-[#102C49]">Customer Contact</div>
                      <div>
                        <span className="text-[#65758A]">Name:</span>{' '}
                        <strong className="text-[#142A43]">{customerName}</strong>
                      </div>
                      <div>
                        <span className="text-[#65758A]">Email:</span>{' '}
                        <strong className="text-[#142A43]">{email}</strong>
                      </div>
                      <div>
                        <span className="text-[#65758A]">Mobile:</span>{' '}
                        <strong className="font-mono tabular-nums text-[#142A43]">
                          {phoneCountryCode} {phone}
                        </strong>
                      </div>
                    </div>

                    <div className="rounded-xl border border-[#E3EAF2] bg-[#F5F8FC]/70 p-4 space-y-2">
                      <div className="font-bold text-[#102C49]">Classification &amp; Tracking</div>
                      <div>
                        <span className="text-[#65758A]">Category:</span>{' '}
                        <strong className="text-[#142A43]">
                          {selectedCategory?.name || '—'}
                          {selectedSubcategory ? ` (${selectedSubcategory.name})` : ''}
                        </strong>
                      </div>
                      <div>
                        <span className="text-[#65758A]">Tracking #:</span>{' '}
                        <strong className="font-mono text-[#142A43]">{trackingNumber.trim() || 'Not provided'}</strong>
                      </div>
                      <div>
                        <span className="text-[#65758A]">Attachments:</span>{' '}
                        <strong className="text-[#142A43] tabular-nums">{files.length} file(s)</strong>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-xl border border-[#E3EAF2] bg-white p-4 space-y-2 text-sm">
                    <div className="text-xs font-semibold text-[#65758A]">Subject</div>
                    <div className="font-bold text-[#102C49]">{subject}</div>
                    <div className="text-xs font-semibold text-[#65758A] pt-2">Description</div>
                    <p className="text-sm text-[#142A43] whitespace-pre-wrap leading-relaxed">{description}</p>
                  </div>

                  <div className="pt-2 flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3">
                    <Button type="button" variant="outline" size="lg" onClick={() => setStep('form')}>
                      <ArrowLeft className="w-4 h-4" />
                      Back to Edit
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="lg"
                      disabled={submitting}
                      onClick={() => submitForm(false)}
                      className="w-full sm:w-auto px-7"
                    >
                      <Send className="w-4 h-4" />
                      {submitting ? 'Registering Complaint...' : 'Submit Complaint'}
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </Card>

          {/* Right Sidebar */}
          <aside className="lg:col-span-4 space-y-5">
            <Card className="rounded-2xl overflow-hidden shadow-[0_12px_32px_rgba(16,44,73,0.06)]">
              <div className="bg-[#EAF3FC]/80 border-b border-[#DCE8F6] px-5 py-3.5 flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-[#1675D1] text-white flex items-center justify-center shrink-0">
                  <Info className="w-3.5 h-3.5" />
                </span>
                <h2 className="text-sm font-bold text-[#102C49] font-display">What Happens After Submission?</h2>
              </div>

              <div className="p-5 space-y-4 text-xs text-[#65758A]">
                <div className="flex items-start gap-3">
                  <span className="w-8 h-8 rounded-full bg-[#E9F8F1] text-[#159B69] flex items-center justify-center shrink-0 mt-0.5">
                    <CheckCircle2 className="w-4 h-4" />
                  </span>
                  <div>
                    <div className="font-bold text-[#102C49] text-[13px]">Immediate Reference Number</div>
                    <p className="mt-0.5 leading-relaxed">
                      You will receive a unique{' '}
                      <span className="font-mono text-[#102C49] font-semibold">GCS-YYYY-XXXXXX</span> ticket ID and an
                      acknowledgement email.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <span className="w-8 h-8 rounded-full bg-[#EAF3FC] text-[#1675D1] flex items-center justify-center shrink-0 mt-0.5">
                    <Search className="w-4 h-4" />
                  </span>
                  <div>
                    <div className="font-bold text-[#102C49] text-[13px]">Investigation &amp; Follow-up</div>
                    <p className="mt-0.5 leading-relaxed">
                      Your case is routed to the responsible branch and monitored under our business-hour SLA targets
                      (Mon&ndash;Sat, 9:30 AM &ndash; 6:00 PM IST).
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <span className="w-8 h-8 rounded-full bg-[#F3EEFE] text-[#6B3FA0] flex items-center justify-center shrink-0 mt-0.5">
                    <Bell className="w-4 h-4" />
                  </span>
                  <div>
                    <div className="font-bold text-[#102C49] text-[13px]">Stay Informed</div>
                    <p className="mt-0.5 leading-relaxed">
                      You will get email updates for key actions, including assignment, progress and resolution.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <span className="w-8 h-8 rounded-full bg-[#FEF6E6] text-[#D99525] flex items-center justify-center shrink-0 mt-0.5">
                    <ShieldCheck className="w-4 h-4" />
                  </span>
                  <div>
                    <div className="font-bold text-[#102C49] text-[13px]">OTP-Protected Tracking</div>
                    <p className="mt-0.5 leading-relaxed">
                      Track your complaint anytime using your ticket number and a 6-digit OTP sent to your registered
                      contact.
                    </p>
                  </div>
                </div>

                <div className="pt-3 border-t border-[#E3EAF2]">
                  <Link
                    to="/track"
                    className="inline-flex items-center gap-1 font-semibold text-[#1675D1] hover:text-[#102C49] transition-colors"
                  >
                    Already have a ticket number? Track it here &rarr;
                  </Link>
                </div>
              </div>
            </Card>

            {/* Support Contact Card */}
            <div className="rounded-2xl border border-[#DCE8F6] bg-gradient-to-br from-[#FFFDF9] via-[#F7FAFE] to-[#EAF3FC] p-5 shadow-[0_8px_24px_rgba(16,44,73,0.05)] space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-full bg-[#EAF3FC] border border-[#C5DCF5] text-[#1675D1] flex items-center justify-center shrink-0">
                  <Headset className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[#102C49] font-display">Need Help?</h3>
                  <p className="text-xs text-[#65758A]">Contact our support team for assistance.</p>
                </div>
              </div>

              <div className="space-y-2 text-xs">
                <a
                  href={`tel:${supportPhone.replace(/\s+/g, '')}`}
                  className="flex items-center gap-2.5 font-semibold text-[#102C49] hover:text-[#1675D1] transition-colors tabular-nums"
                >
                  <Phone className="w-4 h-4 text-[#1675D1] shrink-0" />
                  <span>{supportPhone}</span>
                </a>
                <a
                  href={`mailto:${supportEmail}`}
                  className="flex items-center gap-2.5 font-semibold text-[#102C49] hover:text-[#1675D1] transition-colors break-all"
                >
                  <Mail className="w-4 h-4 text-[#1675D1] shrink-0" />
                  <span>{supportEmail}</span>
                </a>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </CustomerLayout>
  );
}
