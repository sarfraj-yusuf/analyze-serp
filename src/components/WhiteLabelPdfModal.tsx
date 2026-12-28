'use client';

import React, { useState, useEffect, useRef } from 'react';
import { SinglePageAudit } from '@/types/seo';
import { generateWhiteLabelPdfReport, WhiteLabelOptions } from '@/lib/pdf-report-generator';
import {
  X,
  Download,
  Sparkles,
  Building,
  User,
  Mail,
  Palette,
  Type,
  Loader2,
  AlertCircle,
  Upload,
  Trash2,
  FileText,
  ShieldCheck,
} from 'lucide-react';
import { useFocusTrap } from '@/hooks/useFocusTrap';

interface WhiteLabelPdfModalProps {
  isOpen: boolean;
  onClose: () => void;
  audit: SinglePageAudit;
  targetKeyword?: string;
}

const COLOR_PRESETS = [
  { name: 'Emerald Green', hex: '#059669' },
  { name: 'Cyan Blue', hex: '#0284c7' },
  { name: 'Indigo Purple', hex: '#4f46e5' },
  { name: 'Amber Gold', hex: '#d97706' },
  { name: 'Dark Slate', hex: '#0f172a' },
];

const BRANDING_STORAGE_KEY = 'analyzeserp_pdf_branding';

const isValidHex = (hex: string): boolean => /^#?([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/.test(hex);

const normalizeHex = (hex: string): string => {
  const cleaned = hex.startsWith('#') ? hex : `#${hex}`;
  return cleaned;
};

/**
 * Normalizes any uploaded image file (PNG, JPEG, WebP, SVG) to a PNG or JPEG data URL
 * so jsPDF renders it cleanly without format errors.
 */
async function fileToPdfImageDataUrl(file: File): Promise<string> {
  if (file.size > 2 * 1024 * 1024) {
    throw new Error('Logo file exceeds 2 MB limit. Please upload a smaller image.');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read uploaded logo file.'));
    reader.readAsDataURL(file);
  });

  if (file.type === 'image/png' || file.type === 'image/jpeg') {
    return rawDataUrl;
  }

  // Convert SVG / WebP / other image formats to square-fitted PNG via canvas
  return await new Promise<string>((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 256;
      const scale = Math.min(maxDim / Math.max(1, img.width), maxDim / Math.max(1, img.height), 1);
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Unable to process logo image in browser canvas.'));
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = () => reject(new Error('Unsupported or corrupted image file. Use PNG, JPG, WebP, or SVG.'));
    img.src = rawDataUrl;
  });
}

export const WhiteLabelPdfModal: React.FC<WhiteLabelPdfModalProps> = ({
  isOpen,
  onClose,
  audit,
  targetKeyword,
}) => {
  const modalRef = useFocusTrap<HTMLDivElement>({ isOpen, onClose });
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [agencyName, setAgencyName] = useState('Apex Digital Growth Agency');
  const [tagline, setTagline] = useState('');
  const [clientName, setClientName] = useState(() => {
    try {
      return new URL(audit.url).hostname.replace(/^www\./, '');
    } catch {
      return 'Client Website';
    }
  });
  const [auditorEmail, setAuditorEmail] = useState('audit@agency.com');
  const [primaryColorHex, setPrimaryColorHex] = useState('#059669');
  const [customHexInput, setCustomHexInput] = useState('');
  const [logoDataUrl, setLogoDataUrl] = useState<string>('');
  const [executiveNotes, setExecutiveNotes] = useState('');
  const [hideVendorAttribution, setHideVendorAttribution] = useState(true);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isPdfExportDisabled, setIsPdfExportDisabled] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Restore saved agency profile on mount
  useEffect(() => {
    try {
      const saved = localStorage.getItem(BRANDING_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (typeof parsed.agencyName === 'string' && parsed.agencyName.trim()) {
          setAgencyName(parsed.agencyName);
        }
        if (typeof parsed.tagline === 'string') setTagline(parsed.tagline);
        if (typeof parsed.auditorEmail === 'string' && parsed.auditorEmail.trim()) {
          setAuditorEmail(parsed.auditorEmail);
        }
        if (typeof parsed.primaryColorHex === 'string' && isValidHex(parsed.primaryColorHex)) {
          setPrimaryColorHex(parsed.primaryColorHex);
        }
        if (typeof parsed.logoDataUrl === 'string') setLogoDataUrl(parsed.logoDataUrl);
        if (typeof parsed.hideVendorAttribution === 'boolean') {
          setHideVendorAttribution(parsed.hideVendorAttribution);
        }
      }
    } catch {}
  }, []);

  // Keep default client label synced to audited hostname if unchanged
  useEffect(() => {
    if (!audit?.url) return;
    try {
      const host = new URL(audit.url).hostname.replace(/^www\./, '');
      setClientName((prev) => (prev === 'Client Website' || !prev.trim() ? host : prev));
    } catch {}
  }, [audit?.url]);

  // Respect live admin feature flag for White-Label PDF Export
  useEffect(() => {
    if (!isOpen) return;
    let mounted = true;
    fetch('/api/site-config', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (mounted && json?.success && json?.data?.featureFlags?.pdfExport === false) {
          setIsPdfExportDisabled(true);
        } else if (mounted) {
          setIsPdfExportDisabled(false);
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleCustomHexChange = (value: string) => {
    setCustomHexInput(value);
    const normalized = normalizeHex(value);
    if (isValidHex(normalized)) {
      const full =
        normalized.length === 4
          ? `#${normalized[1]}${normalized[1]}${normalized[2]}${normalized[2]}${normalized[3]}${normalized[3]}`
          : normalized;
      setPrimaryColorHex(full);
    }
  };

  const handlePresetClick = (hex: string) => {
    setPrimaryColorHex(hex);
    setCustomHexInput('');
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const normalizedDataUrl = await fileToPdfImageDataUrl(file);
      setLogoDataUrl(normalizedDataUrl);
    } catch (err: any) {
      setError(err?.message || 'Unable to load logo file.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleGeneratePdf = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isPdfExportDisabled) {
      setError('White-Label PDF Export is temporarily paused by an administrator.');
      return;
    }
    setError(null);
    setIsGenerating(true);

    try {
      try {
        localStorage.setItem(
          BRANDING_STORAGE_KEY,
          JSON.stringify({
            agencyName,
            tagline,
            auditorEmail,
            primaryColorHex,
            logoDataUrl: logoDataUrl.length < 350000 ? logoDataUrl : undefined,
            hideVendorAttribution,
          })
        );
      } catch {}

      const options: WhiteLabelOptions = {
        agencyName,
        tagline: tagline.trim() || undefined,
        clientName,
        auditorEmail,
        primaryColorHex,
        logoDataUrl: logoDataUrl || undefined,
        executiveNotes: executiveNotes.trim() || undefined,
        hideVendorAttribution,
        targetKeyword: (targetKeyword || audit.targetKeywordAnalysis?.keyword || '').trim() || undefined,
      };

      await generateWhiteLabelPdfReport(audit, options);
      onClose();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'An unexpected error occurred while generating the PDF.';
      setError(message);
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="whitelabel-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isGenerating) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200 overflow-y-auto"
    >
      <div
        ref={modalRef}
        className="relative w-full max-w-xl max-h-[90vh] overflow-y-auto bg-white dark:bg-slate-900 rounded-2xl p-6 sm:p-7 border border-slate-200/90 dark:border-white/10 shadow-2xl space-y-5 text-slate-800 dark:text-slate-100"
      >
        <button
          type="button"
          onClick={onClose}
          disabled={isGenerating}
          aria-label="Close white label export dialog"
          className="absolute top-5 right-5 p-2 rounded-xl bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/20 text-slate-500 dark:text-gray-300 hover:text-slate-800 dark:hover:text-slate-100 transition-colors cursor-pointer border border-slate-200 dark:border-white/10 disabled:opacity-50"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="space-y-1.5 pt-1 pr-10">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
            <Sparkles className="w-3.5 h-3.5" />
            <span>White-Label B2B Agency Deliverable</span>
          </div>

          <h3 id="whitelabel-modal-title" className="text-xl sm:text-2xl font-bold tracking-tight text-slate-800 dark:text-slate-100">
            Export Executive Client PDF Report
          </h3>

          <p className="text-xs text-slate-600 dark:text-gray-400">
            Customize your agency logo, brand palette, and strategic executive notes. Processed 100% in your browser.
          </p>
        </div>

        <form onSubmit={handleGeneratePdf} className="space-y-4">
          {/* Agency Logo Upload + Agency Name Row */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-start">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-800 dark:text-gray-200 flex items-center gap-1.5">
                <Upload className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>Agency Logo</span>
              </label>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                onChange={handleLogoUpload}
                className="hidden"
                aria-label="Upload custom agency logo"
              />

              {logoDataUrl ? (
                <div className="flex items-center gap-2 p-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.02]">
                  <img
                    src={logoDataUrl}
                    alt="Agency logo preview"
                    className="w-10 h-10 rounded-lg object-contain bg-white border border-slate-200 p-0.5 shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 hover:underline block cursor-pointer"
                    >
                      Change
                    </button>
                    <button
                      type="button"
                      onClick={() => setLogoDataUrl('')}
                      className="text-[11px] font-medium text-rose-600 dark:text-rose-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Remove</span>
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full py-2.5 px-3 rounded-xl border border-dashed border-slate-300 dark:border-white/20 bg-slate-50 dark:bg-white/[0.02] hover:border-emerald-500 text-xs font-medium text-slate-600 dark:text-slate-300 inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Upload className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>Upload Logo</span>
                </button>
              )}
            </div>

            <div className="sm:col-span-2 space-y-3">
              <div className="space-y-1.5">
                <label htmlFor="pdf-agency-name" className="text-xs font-semibold text-slate-800 dark:text-gray-200 flex items-center gap-1.5">
                  <Building className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  Agency / Company Name
                </label>
                <input
                  id="pdf-agency-name"
                  type="text"
                  required
                  value={agencyName}
                  onChange={(e) => setAgencyName(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl glass-input text-xs focus:outline-none shadow-sm font-medium"
                  placeholder="e.g. Apex Digital Growth Agency"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="pdf-tagline" className="text-xs font-semibold text-slate-800 dark:text-gray-200 flex items-center gap-1.5">
                  <Type className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" />
                  Agency Tagline <span className="font-normal text-slate-500 dark:text-gray-500">(Optional)</span>
                </label>
                <input
                  id="pdf-tagline"
                  type="text"
                  value={tagline}
                  onChange={(e) => setTagline(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl glass-input text-xs focus:outline-none shadow-sm font-medium"
                  placeholder="e.g. Data-Driven SEO & Growth Consulting"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="pdf-client-name" className="text-xs font-semibold text-slate-800 dark:text-gray-200 flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                Client Name / Website
              </label>
              <input
                id="pdf-client-name"
                type="text"
                required
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl glass-input text-xs focus:outline-none shadow-sm font-medium"
                placeholder="e.g. Acme Corp"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="pdf-auditor-email" className="text-xs font-semibold text-slate-800 dark:text-gray-200 flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                Auditor Contact Email
              </label>
              <input
                id="pdf-auditor-email"
                type="email"
                required
                value={auditorEmail}
                onChange={(e) => setAuditorEmail(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl glass-input text-xs focus:outline-none shadow-sm font-medium"
                placeholder="e.g. audit@agency.com"
              />
            </div>
          </div>

          {/* Custom Executive Notes */}
          <div className="space-y-1.5">
            <label htmlFor="pdf-executive-notes" className="text-xs font-semibold text-slate-800 dark:text-gray-200 flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>Custom Executive Notes <span className="font-normal text-slate-500 dark:text-gray-500">(Optional — printed on Page 1)</span></span>
            </label>
            <textarea
              id="pdf-executive-notes"
              rows={3}
              maxLength={1200}
              value={executiveNotes}
              onChange={(e) => setExecutiveNotes(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl glass-input text-xs focus:outline-none shadow-sm font-normal resize-y"
              placeholder="Summarize key priorities for your client (e.g., Sprint 1 focus: resolve missing meta description, fix 4 missing image alt tags, and expand H2 FAQ coverage)..."
            />
          </div>

          {/* Color Preset Selector */}
          <div className="space-y-2 pt-0.5">
            <div className="text-xs font-semibold text-slate-800 dark:text-gray-200 flex items-center gap-1.5">
              <Palette className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span>Primary Brand Accent Color</span>
            </div>

            <div role="radiogroup" aria-label="Primary Brand Accent Color" className="flex items-center gap-2 overflow-x-auto pb-1">
              {COLOR_PRESETS.map((color) => (
                <button
                  type="button"
                  key={color.hex}
                  role="radio"
                  aria-checked={primaryColorHex === color.hex}
                  aria-label={`${color.name} brand color`}
                  onClick={() => handlePresetClick(color.hex)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-2 transition-all cursor-pointer border shrink-0 ${
                    primaryColorHex === color.hex && !customHexInput
                      ? 'border-emerald-500 ring-2 ring-emerald-500/30 font-bold bg-slate-100 dark:bg-white/10'
                      : 'border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5'
                  }`}
                >
                  <div className="w-3.5 h-3.5 rounded-full border border-black/20" style={{ backgroundColor: color.hex }} />
                  <span className="text-[11px] text-slate-800 dark:text-gray-200">{color.name}</span>
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-0.5">
              <div className="flex items-center gap-2">
                <label htmlFor="pdf-custom-hex" className="text-[11px] font-medium text-slate-500 dark:text-gray-400 shrink-0">
                  Custom Hex:
                </label>
                <input
                  id="pdf-custom-hex"
                  type="text"
                  value={customHexInput}
                  onChange={(e) => handleCustomHexChange(e.target.value)}
                  className="w-24 px-2.5 py-1.5 rounded-lg glass-input text-xs focus:outline-none shadow-sm font-mono font-medium"
                  placeholder="#059669"
                  maxLength={7}
                  aria-label="Custom hex color value"
                />
                <div
                  className="w-5 h-5 rounded-full border-2 border-slate-300 dark:border-white/20 shrink-0"
                  style={{ backgroundColor: primaryColorHex }}
                  aria-label={`Current color preview: ${primaryColorHex}`}
                />
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={hideVendorAttribution}
                  onChange={(e) => setHideVendorAttribution(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                />
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>Pure White-Label (no vendor watermark)</span>
              </label>
            </div>
          </div>

          {isPdfExportDisabled && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-500/20 text-amber-800 dark:text-amber-300" role="alert">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <p className="text-xs font-medium leading-relaxed">
                White-Label PDF Export is temporarily paused by the site administrator.
              </p>
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-500/20 text-red-700 dark:text-red-300" role="alert">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <p className="text-xs font-medium leading-relaxed">{error}</p>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isGenerating}
              className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 text-slate-700 dark:text-gray-300 text-xs font-semibold transition-all cursor-pointer border border-slate-200 dark:border-white/10 disabled:opacity-50"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={isGenerating || isPdfExportDisabled}
              className="px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center gap-2 transition-all shadow-xs cursor-pointer disabled:opacity-60"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Building Executive PDF...</span>
                </>
              ) : (
                <>
                  <Download className="w-4 h-4" />
                  <span>Download White-Label PDF</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
