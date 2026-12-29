'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Upload,
  Image as ImageIcon,
  Search,
  Check,
  Trash2,
  Save,
  Loader2,
  AlertCircle,
  Copy,
  FileImage,
  AlertTriangle,
  Sparkles,
  FileText,
} from 'lucide-react';
import type { DbBlogMedia } from '@/lib/db';
import type { MediaPostUsage } from '@/lib/blog-utils';

interface MediaLibraryItem extends DbBlogMedia {
  usedIn?: MediaPostUsage[];
}

interface AdminMediaModalProps {
  isOpen: boolean;
  adminKey: string;
  mode: 'cover' | 'inline' | 'manage';
  onClose: () => void;
  onSelectMedia?: (media: DbBlogMedia) => void;
}

async function readImageDimensions(file: File): Promise<{ width: number; height: number } | null> {
  return new Promise((resolve) => {
    const objUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const dims = { width: img.naturalWidth || 0, height: img.naturalHeight || 0 };
      URL.revokeObjectURL(objUrl);
      resolve(dims.width > 0 && dims.height > 0 ? dims : null);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objUrl);
      resolve(null);
    };
    img.src = objUrl;
  });
}

async function optimizeImageToWebP(file: File, maxDimension: number = 1600): Promise<File> {
  // Preserve animated GIFs or already small WebPs if <= maxDimension
  if (file.type === 'image/gif') return file;

  return new Promise((resolve) => {
    const objUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const origW = img.naturalWidth || 0;
      const origH = img.naturalHeight || 0;
      if (origW <= 0 || origH <= 0) {
        URL.revokeObjectURL(objUrl);
        resolve(file);
        return;
      }

      const scale = Math.min(1, maxDimension / Math.max(origW, origH));
      const targetW = Math.max(1, Math.round(origW * scale));
      const targetH = Math.max(1, Math.round(origH * scale));

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        URL.revokeObjectURL(objUrl);
        resolve(file);
        return;
      }

      ctx.drawImage(img, 0, 0, targetW, targetH);
      URL.revokeObjectURL(objUrl);

      canvas.toBlob(
        (blob) => {
          if (!blob) {
            resolve(file);
            return;
          }
          // Only keep WebP if smaller or if resize occurred / PNG-JPG conversion requested
          if (blob.size >= file.size && file.type === 'image/webp' && scale === 1) {
            resolve(file);
            return;
          }
          const baseName = file.name.replace(/\.[^.]+$/, '') || 'blog-image';
          resolve(new File([blob], `${baseName}.webp`, { type: 'image/webp' }));
        },
        'image/webp',
        0.86
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(objUrl);
      resolve(file);
    };
    img.src = objUrl;
  });
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function resolveMediaUrl(rawUrl: string): string {
  if (!rawUrl) return rawUrl;
  if (rawUrl.startsWith('/uploads/blog/')) {
    return rawUrl.replace('/uploads/blog/', '/api/media/blog/');
  }
  return rawUrl;
}

export function AdminMediaModal({
  isOpen,
  adminKey,
  mode,
  onClose,
  onSelectMedia,
}: AdminMediaModalProps) {
  const [items, setItems] = useState<MediaLibraryItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [usageFilter, setUsageFilter] = useState<'all' | 'in_use' | 'unused'>('all');
  const [selectedId, setSelectedId] = useState<number | null>(null);

  // Upload state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadPreviewUrl, setUploadPreviewUrl] = useState<string | null>(null);
  const [uploadDims, setUploadDims] = useState<{ width: number; height: number } | null>(null);
  const [optimizeWebP, setOptimizeWebP] = useState(true);
  const [uploadAlt, setUploadAlt] = useState('');
  const [uploadCaption, setUploadCaption] = useState('');
  const [uploadDescription, setUploadDescription] = useState('');
  const [uploading, setUploading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  // Edit metadata state for selected item
  const [editAlt, setEditAlt] = useState('');
  const [editCaption, setEditCaption] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [savingMeta, setSavingMeta] = useState(false);
  const [metaSaved, setMetaSaved] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const selectedItem = items.find((m) => m.id === selectedId) || null;

  const fetchMedia = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/media', {
        headers: { 'x-admin-key': adminKey },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to fetch media');
      const normalized: MediaLibraryItem[] = (data.media || []).map((m: MediaLibraryItem) => ({
        ...m,
        url: resolveMediaUrl(m.url),
        usedIn: Array.isArray(m.usedIn) ? m.usedIn : [],
      }));
      setItems(normalized);
      if (normalized.length > 0 && !selectedId) {
        setSelectedId(normalized[0].id);
      }
    } catch (err: any) {
      setError(err.message || 'Could not load media library.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && adminKey) {
      fetchMedia();
    }
  }, [isOpen, adminKey]);

  useEffect(() => {
    if (selectedItem) {
      setEditAlt(selectedItem.alt_text || '');
      setEditCaption(selectedItem.caption || '');
      setEditDescription(selectedItem.description || '');
      setMetaSaved(false);
      setConfirmDeleteId(null);
    }
  }, [selectedId, items]);

  useEffect(() => {
    if (!uploadFile) {
      setUploadPreviewUrl(null);
      return;
    }
    const objUrl = URL.createObjectURL(uploadFile);
    setUploadPreviewUrl(objUrl);
    return () => URL.revokeObjectURL(objUrl);
  }, [uploadFile]);

  if (!isOpen) return null;

  const handleFileChosen = async (file: File | null) => {
    if (!file) return;
    setUploadFile(file);
    setUploadNotice(null);
    if (!uploadAlt.trim()) {
      const cleanName = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim();
      setUploadAlt(cleanName);
    }
    const dims = await readImageDimensions(file);
    setUploadDims(dims);
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadFile) {
      setError('Please select an image file first.');
      return;
    }

    setUploading(true);
    setError(null);
    setUploadNotice(null);
    try {
      const origSize = uploadFile.size;
      const finalFile = optimizeWebP ? await optimizeImageToWebP(uploadFile, 1600) : uploadFile;

      const formData = new FormData();
      formData.append('file', finalFile);
      formData.append('alt_text', uploadAlt);
      formData.append('caption', uploadCaption);
      formData.append('description', uploadDescription);

      const res = await fetch('/api/admin/media', {
        method: 'POST',
        headers: { 'x-admin-key': adminKey },
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload failed.');

      const created: MediaLibraryItem = {
        ...data.media,
        url: resolveMediaUrl(data.media.url),
        usedIn: [],
      };
      setItems((prev) => [created, ...prev]);
      setSelectedId(created.id);
      if (finalFile.size < origSize) {
        const pct = Math.round(((origSize - finalFile.size) / origSize) * 100);
        setUploadNotice(
          `Optimized to WebP (${formatBytes(origSize)} -> ${formatBytes(finalFile.size)}, saved ${pct}%).`
        );
      } else {
        setUploadNotice(`Uploaded "${created.filename}" (${formatBytes(created.size_bytes)}).`);
      }
      setUploadFile(null);
      setUploadDims(null);
      setUploadAlt('');
      setUploadCaption('');
      setUploadDescription('');
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch (err: any) {
      setError(err.message || 'Image upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleSaveMeta = async () => {
    if (!selectedItem) return;
    setSavingMeta(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/media/${selectedItem.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-key': adminKey,
        },
        body: JSON.stringify({
          alt_text: editAlt,
          caption: editCaption,
          description: editDescription,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update metadata.');

      setItems((prev) => prev.map((m) => (m.id === selectedItem.id ? data.media : m)));
      setMetaSaved(true);
      setTimeout(() => setMetaSaved(false), 2000);
    } catch (err: any) {
      setError(err.message || 'Failed to update metadata.');
    } finally {
      setSavingMeta(false);
    }
  };

  const handleDelete = async (id: number) => {
    setDeletingId(id);
    setError(null);
    try {
      const res = await fetch(`/api/admin/media/${id}`, {
        method: 'DELETE',
        headers: { 'x-admin-key': adminKey },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to delete image.');

      setItems((prev) => prev.filter((m) => m.id !== id));
      if (selectedId === id) setSelectedId(null);
      setConfirmDeleteId(null);
    } catch (err: any) {
      setError(err.message || 'Could not delete image.');
    } finally {
      setDeletingId(null);
    }
  };

  const filteredItems = items.filter((m) => {
    const usedCount = m.usedIn?.length || 0;
    if (usageFilter === 'in_use' && usedCount === 0) return false;
    if (usageFilter === 'unused' && usedCount > 0) return false;

    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      m.filename.toLowerCase().includes(q) ||
      m.alt_text.toLowerCase().includes(q) ||
      m.caption.toLowerCase().includes(q) ||
      m.description.toLowerCase().includes(q)
    );
  });

  const aspectRatioWarning = (() => {
    if (!uploadDims) return null;
    const { width, height } = uploadDims;
    const ratio = width / Math.max(1, height);
    if (width < 800) {
      return `Low resolution (${width}x${height}px) — 1200x630px+ recommended for sharp cover & OG previews.`;
    }
    if (mode === 'cover' && (ratio < 1.45 || ratio > 2.25)) {
      return `Cover/OG aspect ratio is ${ratio.toFixed(2)}:1 (${width}x${height}px). Wide 1.91:1 (e.g. 1200x630) fits cards best.`;
    }
    return null;
  })();

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center p-3 sm:p-6 bg-slate-950/75 backdrop-blur-xs">
      <div className="w-full max-w-6xl h-[88vh] flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-white/10 flex items-center justify-between gap-3 shrink-0 bg-slate-50/60 dark:bg-white/[0.02]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <ImageIcon className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                Centralized Blog Media Library
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                All images upload to <code className="font-mono text-emerald-600 dark:text-emerald-400">/uploads/blog/</code> with Alt Text, Caption &amp; Description
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {error && (
          <div className="mx-5 mt-3 p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2 shrink-0">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {uploadNotice && (
          <div className="mx-5 mt-3 p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2 shrink-0">
            <Sparkles className="w-4 h-4 shrink-0" />
            <span>{uploadNotice}</span>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-white/10">
          {/* Left: Upload + Grid */}
          <div className="lg:col-span-7 p-5 space-y-4 overflow-y-auto min-h-0">
            {/* Upload Card */}
            <form
              onSubmit={handleUpload}
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                const dropped = e.dataTransfer.files?.[0];
                if (dropped) handleFileChosen(dropped);
              }}
              className={`p-4 rounded-2xl border-2 border-dashed transition-colors space-y-3 ${
                isDragging
                  ? 'border-emerald-500 bg-emerald-500/5'
                  : 'border-slate-200 dark:border-white/15 bg-slate-50/70 dark:bg-white/[0.02]'
              }`}
            >
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
                <div className="w-20 h-14 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-white/10 overflow-hidden flex items-center justify-center shrink-0">
                  {uploadPreviewUrl ? (
                    <img src={uploadPreviewUrl} alt="Preview" className="w-full h-full object-cover" />
                  ) : (
                    <FileImage className="w-5 h-5 text-slate-400" />
                  )}
                </div>

                <div className="flex-1 min-w-0 space-y-1">
                  <div className="text-xs font-bold text-slate-800 dark:text-slate-100">
                    {uploadFile ? uploadFile.name : 'Drop image here or click Browse'}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {uploadFile
                      ? `${formatBytes(uploadFile.size)}${uploadDims ? ` • ${uploadDims.width}×${uploadDims.height}px` : ''} • Ready to upload`
                      : 'PNG, JPG, WebP, GIF, AVIF up to 5 MB (1200×630 recommended for OG)'}
                  </div>
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
                  onChange={(e) => handleFileChosen(e.target.files?.[0] || null)}
                  className="hidden"
                />

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3 py-1.5 rounded-lg text-xs font-bold bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-100 border border-slate-200 dark:border-white/10 shrink-0 cursor-pointer"
                >
                  Browse Image
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={uploadAlt}
                  onChange={(e) => setUploadAlt(e.target.value)}
                  placeholder="Alt Text (SEO & Accessibility)*"
                  className="px-3 py-2 rounded-lg text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-white/10 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-emerald-500"
                />
                <input
                  type="text"
                  value={uploadCaption}
                  onChange={(e) => setUploadCaption(e.target.value)}
                  placeholder="Caption (visible under image)"
                  className="px-3 py-2 rounded-lg text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-white/10 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                <label className="inline-flex items-center gap-2 text-[11px] font-semibold text-slate-700 dark:text-slate-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={optimizeWebP}
                    onChange={(e) => setOptimizeWebP(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                  />
                  <span>Auto-optimize &amp; convert to WebP (max 1600px, faster CWV)</span>
                </label>
              </div>

              {aspectRatioWarning && (
                <div className="p-2 rounded-lg bg-amber-500/10 border border-amber-500/25 text-[11px] text-amber-800 dark:text-amber-300 flex items-start gap-2">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-500" />
                  <span>{aspectRatioWarning}</span>
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  value={uploadDescription}
                  onChange={(e) => setUploadDescription(e.target.value)}
                  placeholder="Description / SEO context (optional)"
                  className="flex-1 px-3 py-2 rounded-lg text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-white/10 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-emerald-500"
                />
                <button
                  type="submit"
                  disabled={uploading || !uploadFile}
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0"
                >
                  {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                  <span>{uploading ? 'Optimizing & Uploading...' : 'Upload to Library'}</span>
                </button>
              </div>
            </form>

            {/* Search & Usage Filter */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search uploaded images by filename, alt text, or caption..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/10 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-emerald-500"
                />
              </div>
              <div className="inline-flex rounded-xl bg-slate-100 dark:bg-white/5 p-0.5 border border-slate-200 dark:border-white/10">
                {(['all', 'in_use', 'unused'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setUsageFilter(tab)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer ${
                      usageFilter === tab
                        ? 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 shadow-xs'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {tab === 'all' ? 'All' : tab === 'in_use' ? 'In Use' : 'Unused'}
                  </button>
                ))}
              </div>
            </div>

            {/* Gallery */}
            {loading ? (
              <div className="py-12 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-emerald-500" />
                <span>Loading media library...</span>
              </div>
            ) : filteredItems.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-white/10 rounded-xl">
                No uploaded images found. Upload your first blog image above!
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pb-2">
                {filteredItems.map((item) => {
                  const isSelected = item.id === selectedId;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedId(item.id)}
                      className={`group text-left rounded-xl overflow-hidden border transition-all cursor-pointer ${
                        isSelected
                          ? 'border-emerald-500 ring-2 ring-emerald-500/20 bg-emerald-500/5'
                          : 'border-slate-200 dark:border-white/10 hover:border-emerald-500/40 bg-white dark:bg-white/[0.02]'
                      }`}
                    >
                      <div className="aspect-[16/10] bg-slate-100 dark:bg-slate-950 overflow-hidden relative">
                        <img
                          src={item.url}
                          alt={item.alt_text || item.filename}
                          className="w-full h-full object-cover"
                        />
                        {isSelected && (
                          <span className="absolute top-2 right-2 w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center shadow">
                            <Check className="w-3 h-3" />
                          </span>
                        )}
                      </div>
                      <div className="p-2 space-y-0.5">
                        <p className="text-[11px] font-semibold text-slate-800 dark:text-slate-200 truncate">
                          {item.alt_text || item.filename}
                        </p>
                        <div className="flex items-center justify-between gap-1 text-[10px] font-mono">
                          <span className="text-slate-400 truncate">{formatBytes(item.size_bytes)}</span>
                          {(item.usedIn?.length || 0) > 0 ? (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-bold shrink-0">
                              {item.usedIn!.length} post{item.usedIn!.length > 1 ? 's' : ''}
                            </span>
                          ) : (
                            <span className="text-slate-400 shrink-0">Unused</span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right: Selected Image SEO Details */}
          <div className="lg:col-span-5 p-5 bg-slate-50/70 dark:bg-white/[0.01] flex flex-col justify-between gap-4 overflow-y-auto min-h-0">
            {selectedItem ? (
              <div className="space-y-3.5">
                <div className="aspect-[16/10] rounded-xl overflow-hidden border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-slate-950">
                  <img
                    src={selectedItem.url}
                    alt={editAlt || selectedItem.filename}
                    className="w-full h-full object-cover"
                  />
                </div>

                <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-950 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10">
                  <span className="truncate">{selectedItem.url}</span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(selectedItem.url);
                      setCopiedUrl(true);
                      setTimeout(() => setCopiedUrl(false), 1500);
                    }}
                    className="text-emerald-600 dark:text-emerald-400 hover:underline shrink-0 cursor-pointer flex items-center gap-1"
                  >
                    <Copy className="w-3 h-3" />
                    <span>{copiedUrl ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>

                <div className="space-y-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Alt Text (SEO)
                    </label>
                    <input
                      type="text"
                      value={editAlt}
                      onChange={(e) => setEditAlt(e.target.value)}
                      placeholder="Describe what the image shows"
                      className="w-full px-3 py-1.5 rounded-lg text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-white/10 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-emerald-500"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Caption
                    </label>
                    <input
                      type="text"
                      value={editCaption}
                      onChange={(e) => setEditCaption(e.target.value)}
                      placeholder="Optional visible caption under image"
                      className="w-full px-3 py-1.5 rounded-lg text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-white/10 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-emerald-500"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Description
                    </label>
                    <textarea
                      rows={3}
                      value={editDescription}
                      onChange={(e) => setEditDescription(e.target.value)}
                      placeholder="Detailed image notes / context"
                      className="w-full px-3 py-1.5 rounded-lg text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-white/10 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-emerald-500 resize-none"
                    />
                  </div>

                  {/* Used In Blog Posts Safety Indicator */}
                  <div className="p-2.5 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-white/10 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-bold text-slate-700 dark:text-slate-200">
                      <span className="flex items-center gap-1.5">
                        <FileText className="w-3.5 h-3.5 text-emerald-500" />
                        <span>Referenced In Blog Posts</span>
                      </span>
                      <span className="font-mono text-[10px] text-slate-500">
                        {selectedItem.usedIn?.length || 0} match{(selectedItem.usedIn?.length || 0) === 1 ? '' : 'es'}
                      </span>
                    </div>
                    {(selectedItem.usedIn?.length || 0) === 0 ? (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Safe to delete — not currently referenced by any DB blog post.
                      </p>
                    ) : (
                      <div className="space-y-1 max-h-24 overflow-y-auto">
                        {selectedItem.usedIn!.map((ref) => (
                          <div
                            key={ref.id}
                            className="flex items-center justify-between gap-2 text-[11px] px-2 py-1 rounded bg-slate-50 dark:bg-white/[0.03]"
                          >
                            <span className="truncate text-slate-800 dark:text-slate-200 font-medium">
                              {ref.title}
                            </span>
                            <span className="font-mono text-[10px] text-emerald-600 dark:text-emerald-400 shrink-0 uppercase">
                              {ref.usage} • {ref.status}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {confirmDeleteId === selectedItem.id && (selectedItem.usedIn?.length || 0) > 0 && (
                    <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-[11px] text-rose-700 dark:text-rose-300 flex items-start gap-2">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-rose-500" />
                      <span>
                        <strong>Caution:</strong> Deleting this image will break visuals in{' '}
                        {selectedItem.usedIn!.length} blog post{selectedItem.usedIn!.length > 1 ? 's' : ''}!
                      </span>
                    </div>
                  )}

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={handleSaveMeta}
                      disabled={savingMeta}
                      className="flex-1 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 dark:bg-white/10 dark:hover:bg-white/15 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      {savingMeta ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                      <span>{metaSaved ? 'Saved!' : 'Save Metadata'}</span>
                    </button>
                    {confirmDeleteId === selectedItem.id ? (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={deletingId === selectedItem.id}
                          onClick={() => handleDelete(selectedItem.id)}
                          className="px-2.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                        >
                          {deletingId === selectedItem.id ? 'Deleting...' : 'Confirm'}
                        </button>
                        <button
                          type="button"
                          disabled={deletingId === selectedItem.id}
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-2 rounded-lg bg-slate-200 dark:bg-white/10 text-slate-700 dark:text-slate-200 text-xs cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(selectedItem.id)}
                        className="p-2 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 transition-colors cursor-pointer"
                        title="Delete image"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-xs text-slate-500 dark:text-slate-400 text-center my-auto">
                Select an image from the left gallery to inspect or edit its SEO Alt Text, Caption, and Description.
              </div>
            )}

            {selectedItem && mode !== 'manage' && onSelectMedia && (
              <button
                type="button"
                onClick={() => {
                  onSelectMedia({
                    ...selectedItem,
                    alt_text: editAlt,
                    caption: editCaption,
                    description: editDescription,
                  });
                  onClose();
                }}
                className="w-full px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm transition-colors cursor-pointer shrink-0"
              >
                <Check className="w-4 h-4" />
                <span>
                  {mode === 'cover' ? 'Use as Cover Image' : 'Insert Image into Post'}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
