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
} from 'lucide-react';
import type { DbBlogMedia } from '@/lib/db';

interface AdminMediaModalProps {
  isOpen: boolean;
  adminKey: string;
  mode: 'cover' | 'inline' | 'manage';
  onClose: () => void;
  onSelectMedia?: (media: DbBlogMedia) => void;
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
  const [items, setItems] = useState<DbBlogMedia[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<number | null>(null);

  // Upload state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadPreviewUrl, setUploadPreviewUrl] = useState<string | null>(null);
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
      const normalized = (data.media || []).map((m: DbBlogMedia) => ({
        ...m,
        url: resolveMediaUrl(m.url),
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

  const handleFileChosen = (file: File | null) => {
    if (!file) return;
    setUploadFile(file);
    if (!uploadAlt.trim()) {
      const cleanName = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim();
      setUploadAlt(cleanName);
    }
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadFile) {
      setError('Please select an image file first.');
      return;
    }

    setUploading(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append('file', uploadFile);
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

      const created: DbBlogMedia = data.media;
      setItems((prev) => [created, ...prev]);
      setSelectedId(created.id);
      setUploadFile(null);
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
    if (!confirm('Delete this image permanently from the media library?')) return;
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
    } catch (err: any) {
      setError(err.message || 'Could not delete image.');
    }
  };

  const filteredItems = items.filter((m) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      m.filename.toLowerCase().includes(q) ||
      m.alt_text.toLowerCase().includes(q) ||
      m.caption.toLowerCase().includes(q) ||
      m.description.toLowerCase().includes(q)
    );
  });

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
                      ? `${formatBytes(uploadFile.size)} • Ready to upload`
                      : 'PNG, JPG, WebP, GIF, AVIF up to 5 MB'}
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
                  <span>{uploading ? 'Uploading...' : 'Upload to Library'}</span>
                </button>
              </div>
            </form>

            {/* Search */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search uploaded images by filename, alt text, or caption..."
                className="w-full pl-9 pr-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/10 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-emerald-500"
              />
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
                        <p className="text-[10px] font-mono text-slate-400 truncate">
                          {formatBytes(item.size_bytes)}
                        </p>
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
                    <button
                      type="button"
                      onClick={() => handleDelete(selectedItem.id)}
                      className="p-2 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 transition-colors cursor-pointer"
                      title="Delete image"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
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
