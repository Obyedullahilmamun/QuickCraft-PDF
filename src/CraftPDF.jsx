import { useCallback, useEffect, useRef, useState } from 'react';
import { PDFDocument } from 'pdf-lib';
import { Document, Page, pdfjs } from 'react-pdf';
import 'react-pdf/dist/Page/AnnotationLayer.css';
import 'react-pdf/dist/Page/TextLayer.css';
import './App.css';
import Navbar from './components/Navbar.jsx';
import Footer from './components/Footer.jsx';
import { ScissorsIcon } from './icons.jsx';
import { makeZip } from './zip.js';

pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

const formatBytes = (bytes) => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

const pad2 = (value) => String(value).padStart(2, '0');

const safeBaseName = (name) =>
  name.replace(/\.pdf$/i, '').replace(/[^\w.-]+/g, '-');

const downloadBlob = (bytes, name, type = 'application/zip') => {
  const blob = bytes instanceof Blob ? bytes : new Blob([bytes], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
};

const parsePages = (value, total) => {
  const pages = new Set();
  for (const part of value.split(',')) {
    const token = part.trim();
    if (!token) continue;
    const range = token.match(/^(\d+)\s*-\s*(\d+)$/);
    if (range) {
      const start = Number(range[1]);
      const end = Number(range[2]);
      if (start < 1 || end < start || end > total)
        throw new Error(`Use page ranges between 1 and ${total}.`);
      for (let page = start; page <= end; page += 1) pages.add(page - 1);
    } else if (/^\d+$/.test(token)) {
      const page = Number(token);
      if (page < 1 || page > total)
        throw new Error(`Use page numbers between 1 and ${total}.`);
      pages.add(page - 1);
    } else {
      throw new Error('Enter pages like 1, 3-5, 8.');
    }
  }
  return [...pages].sort((a, b) => a - b);
};

const ZoomIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none">
    <path
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2"
      d="m21 21-6-6m2-5a7 7 0 1 1-14 0 7 7 0 0 1 14 0"
    />
  </svg>
);

const TrashIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none">
    <path
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2"
      d="M4 7h16M9 7V5h6v2m-8 0 1 14h10l1-14M10 11v6m4-6v6"
    />
  </svg>
);

const PlusIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none">
    <path stroke="currentColor" strokeLinecap="round" strokeWidth="2" d="M12 5v14M5 12h14" />
  </svg>
);

const UploadIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none">
    <path
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2"
      d="M12 16V4m0 0L8 8m4-4l4 4M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"
    />
  </svg>
);



const RangeIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none">
    <rect x="3" y="4" width="18" height="16" rx="2" stroke="currentColor" strokeWidth="1.8" />
    <path stroke="currentColor" strokeWidth="1.8" d="M3 10h18M3 15h18" />
  </svg>
);

const ExtractIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none">
    <rect x="3" y="4" width="18" height="16" rx="2" stroke="currentColor" strokeWidth="1.8" />
    <path stroke="currentColor" strokeWidth="1.8" d="M8 9h8M8 13h5M8 17h8" />
  </svg>
);

const PartsIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none">
    <rect x="3" y="4" width="18" height="16" rx="2" stroke="currentColor" strokeWidth="1.8" />
    <path stroke="currentColor" strokeWidth="1.8" d="M9 4v16M15 4v16" />
  </svg>
);

const SizeIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none">
    <ellipse cx="12" cy="6" rx="7" ry="3" stroke="currentColor" strokeWidth="1.8" />
    <path
      stroke="currentColor"
      strokeWidth="1.8"
      d="M5 6v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3"
    />
  </svg>
);

export default function CraftPDF() {
  const inputRef = useRef(null);
  const fileUrlRef = useRef(null);
  const [file, setFile] = useState(null);
  const [fileUrl, setFileUrl] = useState(null);
  const [pageCount, setPageCount] = useState(0);
  const [mode, setMode] = useState('range');
  const [rangeMode, setRangeMode] = useState('custom');
  const [ranges, setRanges] = useState([{ from: 1, to: 1 }]);
  const [mergeRanges, setMergeRanges] = useState(false);
  const [fixedSize, setFixedSize] = useState('2');
  const [partsCount, setPartsCount] = useState('2');
  const [extractMode, setExtractMode] = useState('all');
  const [extractPages, setExtractPages] = useState('');
  const [mergeExtracted, setMergeExtracted] = useState(true);
  const [sizeLimit, setSizeLimit] = useState('1');
  const [sizeUnit, setSizeUnit] = useState('MB');
  const [allowCompress, setAllowCompress] = useState(true);
  const [zoomPage, setZoomPage] = useState(null);
  const [viewportWidth, setViewportWidth] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1024
  );
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    document.title = 'QuickCraft - Free PDF Splitter & Extractor';
  }, []);

  useEffect(() => {
    fileUrlRef.current = fileUrl;
  }, [fileUrl]);

  useEffect(() => {
    return () => {
      if (fileUrlRef.current) {
        URL.revokeObjectURL(fileUrlRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const clearMessages = () => {
    setMessage('');
    setError('');
  };

  const loadFile = useCallback(
    async (nextFile) => {
      clearMessages();
      if (!nextFile) return;
      if (nextFile.type !== 'application/pdf' && !nextFile.name.toLowerCase().endsWith('.pdf')) {
        setError('Choose a PDF file.');
        return;
      }
      setBusy(true);
      try {
        const arrayBuffer = await nextFile.arrayBuffer();
        const doc = await PDFDocument.load(arrayBuffer);
        const count = doc.getPageCount();
        if (!count) throw new Error('This PDF has no pages.');

        if (fileUrl) URL.revokeObjectURL(fileUrl);
        const url = URL.createObjectURL(nextFile);

        setFile(nextFile);
        setFileUrl(url);
        setPageCount(count);
        setRanges([{ from: 1, to: count }]);
        setExtractPages('');
        setMessage(`Loaded ${count} ${count === 1 ? 'page' : 'pages'}.`);
      } catch (cause) {
        setFile(null);
        setFileUrl(null);
        setPageCount(0);
        setError(
          cause?.message?.includes('encrypted')
            ? 'This PDF is password-protected. Unlock it before uploading.'
            : 'Could not read this PDF. It may be damaged or password-protected.'
        );
      } finally {
        setBusy(false);
        if (inputRef.current) inputRef.current.value = '';
      }
    },
    [fileUrl]
  );

  useEffect(() => {
    if (!zoomPage) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setZoomPage(null);
      if (event.key === 'ArrowLeft') setZoomPage((page) => Math.max(1, page - 1));
      if (event.key === 'ArrowRight') setZoomPage((page) => Math.min(pageCount, page + 1));
    };
    document.addEventListener('keydown', onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [zoomPage, pageCount]);

  const addRange = () => {
    setRanges((prev) => {
      const last = prev[prev.length - 1];
      const start = last && last.to >= pageCount ? 1 : last ? last.to + 1 : 1;
      const end = Math.min(start, pageCount);
      return [...prev, { from: Math.max(1, start), to: Math.max(1, end) }];
    });
    clearMessages();
  };

  const removeRange = (index) => {
    setRanges((prev) => prev.filter((_, itemIndex) => itemIndex !== index));
    clearMessages();
  };

  const updateRange = (index, field, value) => {
    if (value === '') {
      setRanges((prev) =>
        prev.map((range, itemIndex) => (itemIndex === index ? { ...range, [field]: '' } : range))
      );
      clearMessages();
      return;
    }
    const number = Math.floor(Number(value));
    if (!Number.isFinite(number)) return;
    setRanges((prev) =>
      prev.map((range, itemIndex) => (itemIndex === index ? { ...range, [field]: number } : range))
    );
    clearMessages();
  };

  const normalizeRange = (index, field) => {
    setRanges((prev) =>
      prev.map((range, itemIndex) => {
        if (itemIndex !== index) return range;
        const max = Math.max(1, pageCount || 1);
        const raw = Number(range[field]);
        const clamped = Number.isFinite(raw) && raw >= 1 ? Math.min(max, Math.floor(raw)) : 1;
        return { ...range, [field]: clamped };
      })
    );
  };

  const makePdf = async (source, indices) => {
    const output = await PDFDocument.create();
    const copied = await output.copyPages(source, indices);
    copied.forEach((page) => output.addPage(page));
    return output.save({ useObjectStreams: allowCompress });
  };

  const runSplit = async () => {
    clearMessages();
    if (!file) {
      setError('Upload a PDF first.');
      return;
    }
    setBusy(true);

    try {
      const source = await PDFDocument.load(await file.arrayBuffer());
      const base = safeBaseName(file.name);
      const created = [];
      let oversized = 0;

      const add = async (indices, suffix) => {
        const bytes = await makePdf(source, indices);
        created.push({ name: `${base}-${suffix}.pdf`, bytes });
      };

      if (mode === 'range' && rangeMode === 'custom') {
        if (!ranges.length) throw new Error('Add at least one page range.');
        const normalizedRanges = ranges.map((range) => ({
          from: Number(range.from),
          to: Number(range.to),
        }));
        const invalid = normalizedRanges.some(
          (range) =>
            !Number.isInteger(range.from) ||
            !Number.isInteger(range.to) ||
            range.from < 1 ||
            range.to > pageCount ||
            range.from > range.to
        );
        if (invalid) throw new Error(`Each range must stay between pages 1 and ${pageCount}.`);

        if (mergeRanges) {
          const indices = [
            ...new Set(
              normalizedRanges.flatMap((range) =>
                Array.from(
                  { length: range.to - range.from + 1 },
                  (_, offset) => range.from - 1 + offset
                )
              )
            ),
          ].sort((a, b) => a - b);
          await add(indices, 'merged');
        } else {
          for (let index = 0; index < normalizedRanges.length; index += 1) {
            const range = normalizedRanges[index];
            const pages = Array.from(
              { length: range.to - range.from + 1 },
              (_, offset) => range.from - 1 + offset
            );
            await add(pages, `range-${pad2(index + 1)}`);
          }
        }
      } else if (mode === 'range') {
        const size = Math.max(1, Math.floor(Number(fixedSize) || 1));
        let part = 0;
        for (let start = 0; start < pageCount; start += size) {
          part += 1;
          const pages = Array.from(
            { length: Math.min(size, pageCount - start) },
            (_, offset) => start + offset
          );
          await add(pages, `part-${pad2(part)}`);
        }
      } else if (mode === 'parts') {
        const parts = Math.floor(Number(partsCount));
        if (!Number.isFinite(parts) || parts < 1) {
          throw new Error('Enter how many parts to split into (at least 1).');
        }
        if (parts > pageCount) {
          throw new Error(
            `Cannot split ${pageCount} page${pageCount === 1 ? '' : 's'} into ${parts} parts. Maximum is ${pageCount}.`
          );
        }

        const baseSize = Math.floor(pageCount / parts);
        const remainder = pageCount % parts;
        let start = 0;
        for (let index = 0; index < parts; index += 1) {
          const size = baseSize + (index < remainder ? 1 : 0);
          const pages = Array.from(
            { length: size },
            (_, offset) => start + offset
          );
          start += size;
          await add(pages, `part-${pad2(index + 1)}`);
        }
      } else if (mode === 'extract') {
        const indices =
          extractMode === 'all' || extractPages.trim().toLowerCase() === 'all'
            ? Array.from({ length: pageCount }, (_, index) => index)
            : parsePages(extractPages, pageCount);

        if (!indices.length) throw new Error('Select at least one page to extract.');

        if (mergeExtracted || extractMode === 'all') {
          await add(indices, 'extracted');
        } else {
          for (let index = 0; index < indices.length; index += 1) {
            await add([indices[index]], `page-${pad2(index + 1)}`);
          }
        }
      } else {
        const limit = Number(sizeLimit) * (sizeUnit === 'MB' ? 1024 * 1024 : 1024);
        if (!Number.isFinite(limit) || limit <= 0) {
          throw new Error('Enter a file size greater than zero.');
        }

        const groups = [];
        let current = { indices: [], bytes: null };
        for (let index = 0; index < pageCount; index += 1) {
          const candidateIndices = [...current.indices, index];
          const candidateBytes = await makePdf(source, candidateIndices);
          if (candidateBytes.byteLength > limit && current.indices.length) {
            groups.push(current);
            current = { indices: [index], bytes: candidateBytes };
          } else {
            current = { indices: candidateIndices, bytes: candidateBytes };
          }
        }
        if (current.indices.length) groups.push(current);

        oversized = groups.filter((group) => group.bytes.byteLength > limit).length;
        groups.forEach((group, index) => {
          created.push({
            name: `${base}-part-${pad2(index + 1)}.pdf`,
            bytes: group.bytes,
          });
        });
      }

      if (created.length === 1 && mode !== 'parts') {
        downloadBlob(created[0].bytes, created[0].name, 'application/pdf');
        setMessage(
          `Created ${created[0].name}.${
            oversized ? `; ${oversized} file${oversized === 1 ? '' : 's'} exceed the limit alone` : ''
          }`
        );
      } else {
        const zipName = `${base}-${
          mode === 'extract' ? 'extracted' : mode === 'parts' ? 'parts' : 'split'
        }.zip`;
        downloadBlob(
          makeZip(created.map(({ name, bytes }) => ({ name, data: bytes }))),
          zipName
        );
        setMessage(
          `Packaged ${created.length} PDF${created.length === 1 ? '' : 's'} into ${zipName}.${
            oversized ? `; ${oversized} file${oversized === 1 ? '' : 's'} exceed the limit alone` : ''
          }`
        );
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not split this PDF.');
    } finally {
      setBusy(false);
    }
  };

  const reset = () => {
    if (fileUrl) URL.revokeObjectURL(fileUrl);
    setFile(null);
    setFileUrl(null);
    setPageCount(0);
    setRanges([{ from: 1, to: 1 }]);
    setExtractPages('');
    setZoomPage(null);
    setMessage('');
    setError('');
    setDragging(false);
    if (inputRef.current) inputRef.current.value = '';
  };

  const estimatedOutputs = (() => {
    if (mode === 'range') {
      if (rangeMode === 'custom') {
        if (mergeRanges) return 1;
        return ranges.filter((range) => {
          const from = Number(range.from);
          const to = Number(range.to);
          return Number.isInteger(from) && Number.isInteger(to) && from >= 1 && to >= from && to <= pageCount;
        }).length;
      }
      const size = Math.max(1, Math.floor(Number(fixedSize) || 1));
      return pageCount ? Math.ceil(pageCount / size) : 0;
    }
    if (mode === 'parts') {
      if (!pageCount) return 0;
      const parts = Math.floor(Number(partsCount));
      if (!Number.isFinite(parts) || parts < 1) return 0;
      return Math.min(parts, pageCount);
    }
    if (mode === 'extract') {
      if (extractMode === 'all') return mergeExtracted ? 1 : pageCount;
      try {
        const trimmed = extractPages.trim();
        if (!trimmed) return 0;
        const pages =
          trimmed.toLowerCase() === 'all'
            ? Array.from({ length: pageCount })
            : parsePages(trimmed, pageCount);
        return mergeExtracted ? 1 : pages.length;
      } catch {
        return 0;
      }
    }
    return 0;
  })();

  const primaryLabel = busy
    ? 'Working…'
    : mode === 'extract'
      ? 'Extract pages'
      : mode === 'parts'
        ? 'Split into parts'
        : mode === 'size'
          ? 'Split by size'
          : 'Split PDF';

  return (
    <div className="app-container split-pdf-page">
      <Navbar brandPrefix="Quick" brandHighlight="Craft" BrandIcon={ScissorsIcon} />

      <main className="split-pdf-main">
        <section className="split-hero">
          <h1>
            Split your PDF<span className="split-hero__dot">.</span>
          </h1>
          <p>            
            Split your PDF by page range, extract selected pages, divide it into equal parts, 
            or split it by file size. Everything is processed on your device, keeping your files private.
          </p>
          <div className="split-hero__badges">
            <span className="split-hero__badge">No upload</span>
            <span className="split-hero__badge">ZIP export</span>
            <span className="split-hero__badge">Works offline</span>
          </div>
        </section>

        <div className="split-layout">
          <section className="split-card split-card--workspace" aria-label="PDF source and pages">
            <div className="split-card__head">
              <div>
                <span className="split-kicker">Document</span>
                <h2>{file ? 'Ready to split' : 'Add a PDF'}</h2>
              </div>
              <span className="split-pill">{file ? `${pageCount} pages` : 'No file loaded'}</span>
            </div>

            <input
              ref={inputRef}
              className="split-file-input"
              type="file"
              accept="application/pdf,.pdf"
              onChange={(event) => loadFile(event.target.files?.[0])}
            />

            {!file ? (
              <button
                type="button"
                className={`split-dropzone ${dragging ? 'is-dragging' : ''}`}
                onClick={() => inputRef.current?.click()}
                onDragOver={(event) => {
                  event.preventDefault();
                  setDragging(true);
                }}
                onDragEnter={(event) => {
                  event.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget)) {
                    setDragging(false);
                  }
                }}
                onDrop={(event) => {
                  event.preventDefault();
                  setDragging(false);
                  loadFile(event.dataTransfer.files?.[0]);
                }}
              >
                <span className="split-dropzone__icon">
                  <UploadIcon />
                </span>
                <strong>Choose a PDF or drop it here</strong>
                <span>PDF files only · processed in your browser</span>
              </button>
            ) : (
              <>
                <div className="split-file-bar">
                  <span className="split-file-badge">PDF</span>
                  <div className="split-file-meta">
                    <strong title={file.name}>{file.name}</strong>
                    <span>
                      {pageCount} page{pageCount === 1 ? '' : 's'} · {formatBytes(file.size)}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="split-file-remove"
                    onClick={reset}
                    disabled={busy}
                    title="Remove PDF"
                    aria-label="Remove PDF"
                  >
                    <TrashIcon />
                  </button>
                </div>

                <div className="split-preview">
                  <div className="split-preview__head">
                    <div>
                      <span className="split-kicker">Pages</span>
                      <div className="split-preview__title-row">
                        <h3>Page preview</h3>
                        <span className="split-pill split-pill--soft">{pageCount} total</span>
                      </div>
                    </div>
                    <span className="split-preview__hint">Click a page to zoom</span>
                  </div>

                  <div className="split-preview__scroll">
                    <Document file={fileUrl} loading={<div className="split-preview__loading">Loading pages…</div>}>
                      <div className="split-page-grid">
                        {fileUrl &&
                          Array.from({ length: pageCount }, (_, index) => {
                            const page = index + 1;
                            return (
                              <div
                                key={page}
                                className="split-page"
                                role="button"
                                tabIndex={0}
                                aria-label={`View page ${page}`}
                                onClick={() => setZoomPage(page)}
                                onKeyDown={(event) => {
                                  if (event.key !== 'Enter' && event.key !== ' ') return;
                                  event.preventDefault();
                                  setZoomPage(page);
                                }}
                              >
                                <div className="split-page__canvas">
                                  <Page
                                    pageNumber={page}
                                    width={120}
                                    renderAnnotationLayer={false}
                                    renderTextLayer={false}
                                  />
                                </div>
                                <span className="split-page__num">{page}</span>
                                <button
                                  type="button"
                                  className="split-page__zoom"
                                  title="View page"
                                  aria-label={`View page ${page}`}
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    setZoomPage(page);
                                  }}
                                >
                                  <ZoomIcon />
                                </button>
                              </div>
                            );
                          })}
                      </div>
                    </Document>
                  </div>
                </div>
              </>
            )}
          </section>

          <aside className="split-card split-card--settings" aria-label="Split settings">
            <div className="split-tabs" role="tablist" aria-label="Split method">
              {[
                ['range', 'Range', <RangeIcon key="r" />],
                ['extract', 'Extract', <ExtractIcon key="e" />],
                ['parts', 'Parts', <PartsIcon key="p" />],
                ['size', 'Size', <SizeIcon key="s" />],
              ].map(([id, label, icon]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={mode === id}
                  className={`split-tab ${mode === id ? 'is-active' : ''}`}
                  onClick={() => {
                    setMode(id);
                    clearMessages();
                  }}
                >
                  <span className="split-tab-icon">{icon}</span>
                  {label}
                </button>
              ))}
            </div>

            <div className="split-options">
              {mode === 'range' && (
                <>
                  <div className="split-subtabs">
                    <button
                      type="button"
                      className={`split-subtab ${rangeMode === 'custom' ? 'is-active' : ''}`}
                      onClick={() => {
                        setRangeMode('custom');
                        clearMessages();
                      }}
                    >
                      Custom
                    </button>
                    <button
                      type="button"
                      className={`split-subtab ${rangeMode === 'fixed' ? 'is-active' : ''}`}
                      onClick={() => {
                        setRangeMode('fixed');
                        clearMessages();
                      }}
                    >
                      Fixed
                    </button>
                  </div>

                  {rangeMode === 'custom' && (
                    <div className="split-ranges-list">
                      {ranges.map((range, index) => (
                        <div key={index} className="split-range-card">
                          {ranges.length > 1 && (
                            <button
                              type="button"
                              className="split-range-remove"
                              onClick={() => removeRange(index)}
                              title="Remove range"
                            >
                              <TrashIcon />
                            </button>
                          )}
                          <div className="split-range-label">
                            <span className="split-range-drag" aria-hidden="true">
                              ⠿
                            </span>
                            Range <strong>{index + 1}</strong>
                          </div>
                          <div className="split-range-inputs">
                            <label className="split-field">
                              <span>From page</span>
                              <input
                                type="number"
                                min={1}
                                max={pageCount}
                                value={range.from}
                                onChange={(event) =>
                                  updateRange(index, 'from', event.target.value)
                                }
                                onBlur={() => normalizeRange(index, 'from')}
                                disabled={!file}
                              />
                            </label>
                            <span className="split-range-arrow">→</span>
                            <label className="split-field">
                              <span>To page</span>
                              <input
                                type="number"
                                min={1}
                                max={pageCount}
                                value={range.to}
                                onChange={(event) => updateRange(index, 'to', event.target.value)}
                                onBlur={() => normalizeRange(index, 'to')}
                                disabled={!file}
                              />
                            </label>
                          </div>
                        </div>
                      ))}
                      <button
                        type="button"
                        className="split-add-range"
                        onClick={addRange}
                        disabled={!file}
                      >
                        <PlusIcon /> Add Range
                      </button>
                      <label className="split-checkbox">
                        <input
                          type="checkbox"
                          checked={mergeRanges}
                          onChange={(event) => setMergeRanges(event.target.checked)}
                        />
                        <span>Merge all ranges into one PDF</span>
                      </label>
                    </div>
                  )}

                  {rangeMode === 'fixed' && (
                    <div className="split-fixed-wrap">
                      <label className="split-field">
                        <span>Split into page ranges of</span>
                        <input
                          type="number"
                          min={1}
                          max={pageCount || undefined}
                          value={fixedSize}
                          onChange={(event) => setFixedSize(event.target.value)}
                          disabled={!file}
                        />
                      </label>
                      <div className="split-info-box">
                        This PDF will be split into files of{' '}
                        <strong>{fixedSize}</strong> page{Number(fixedSize) === 1 ? '' : 's'} each.
                        {pageCount > 0 && (
                          <>
                            {' '}
                            <strong>
                              {Math.ceil(
                                pageCount / Math.max(1, Number(fixedSize) || 1)
                              )}{' '}
                              PDF
                              {Math.ceil(pageCount / Math.max(1, Number(fixedSize) || 1)) === 1
                                ? ''
                                : 's'}
                            </strong>{' '}
                            will be created.
                          </>
                        )}
                      </div>
                    </div>
                  )}
                </>
              )}

              {mode === 'extract' && (
                <>
                  <div className="split-subtabs">
                    <button
                      type="button"
                      className={`split-subtab ${extractMode === 'all' ? 'is-active' : ''}`}
                      onClick={() => {
                        setExtractMode('all');
                        clearMessages();
                      }}
                    >
                      All pages
                    </button>
                    <button
                      type="button"
                      className={`split-subtab ${extractMode === 'custom' ? 'is-active' : ''}`}
                      onClick={() => {
                        setExtractMode('custom');
                        clearMessages();
                      }}
                    >
                      Select pages
                    </button>
                  </div>

                  {extractMode === 'custom' && (
                    <div className="split-extract-wrap">
                      <label className="split-field">
                        <span>Pages to extract</span>
                        <input
                          value={extractPages}
                          onChange={(event) => {
                            setExtractPages(event.target.value);
                            clearMessages();
                          }}
                          placeholder="e.g. 1, 5-8, 12"
                          disabled={!file}
                        />
                        <small>
                          Use page numbers and ranges, for example 1-3, 5, 8-10. Available:{' '}
                          {pageCount || '—'}
                        </small>
                      </label>
                      <label className="split-checkbox">
                        <input
                          type="checkbox"
                          checked={mergeExtracted}
                          onChange={(event) => setMergeExtracted(event.target.checked)}
                        />
                        <span>Merge extracted pages into one PDF</span>
                      </label>
                    </div>
                  )}

                  <div className="split-info-box">
                    {extractMode === 'all' ? (
                      <>
                        All <strong>{pageCount}</strong> page{pageCount === 1 ? '' : 's'} will be
                        extracted.
                      </>
                    ) : (
                      <>
                        Selected pages will be converted into{' '}
                        {mergeExtracted || extractMode === 'all' ? 'one PDF file' : 'separate PDF files'}
                        {estimatedOutputs > 0 && (
                          <>
                            {' '}
                            <strong>
                              {estimatedOutputs} PDF{estimatedOutputs === 1 ? '' : 's'}
                            </strong>{' '}
                            will be created.
                          </>
                        )}
                      </>
                    )}
                  </div>
                </>
              )}

              {mode === 'parts' && (
                <div className="split-parts-wrap">
                  <div className="split-info-row">
                    <div>
                      <strong>Total pages:</strong> {pageCount}
                    </div>
                    <div>
                      <strong>Parts:</strong>{' '}
                      {pageCount
                        ? Math.min(
                            Math.max(1, Math.floor(Number(partsCount) || 1)),
                            pageCount
                          )
                        : '—'}
                    </div>
                  </div>
                  <label className="split-field">
                    <span>Split into how many PDF files</span>
                    <input
                      type="number"
                      min={1}
                      max={pageCount || undefined}
                      value={partsCount}
                      onChange={(event) => {
                        setPartsCount(event.target.value);
                        clearMessages();
                      }}
                      disabled={!file}
                    />
                  </label>
                  <div className="split-info-box">
                    {(() => {
                      const parts = Math.floor(Number(partsCount));
                      if (!pageCount || !Number.isFinite(parts) || parts < 1)
                        return <>Enter the number of equal parts you want.</>;
                      if (parts > pageCount)
                        return (
                          <>
                            A {pageCount}-page PDF can be split into at most{' '}
                            <strong>{pageCount}</strong> part{pageCount === 1 ? '' : 's'}.
                          </>
                        );
                      const baseSize = Math.floor(pageCount / parts);
                      const remainder = pageCount % parts;
                      const bigParts = remainder;
                      const smallParts = parts - remainder;
                      return (
                        <>
                          The PDF will be split into <strong>{parts}</strong> equally
                          distributed file{parts === 1 ? '' : 's'}: each file gets{' '}
                          {baseSize + (bigParts > 0 ? 1 : 0)} page
                          {baseSize + (bigParts > 0 ? 1 : 0) === 1 ? '' : 's'}
                          {smallParts > 0 && bigParts > 0 && (
                            <>
                              {' '}
                              or {baseSize} page{baseSize === 1 ? '' : 's'}
                            </>
                          )}
                          . All {parts} PDF{parts === 1 ? '' : 's'} are packed into one
                          ZIP file.
                        </>
                      );
                    })()}
                  </div>
                </div>
              )}

              {mode === 'size' && (
                <div className="split-size-wrap">
                  <div className="split-info-row">
                    <div>
                      <strong>Original size:</strong> {formatBytes(file?.size || 0)}
                    </div>
                    <div>
                      <strong>Total pages:</strong> {pageCount}
                    </div>
                  </div>
                  <label className="split-field">
                    <span>Maximum size per file</span>
                    <div className="split-size-input">
                      <input
                        type="number"
                        min={0.01}
                        step="any"
                        value={sizeLimit}
                        onChange={(event) => setSizeLimit(event.target.value)}
                        disabled={!file}
                      />
                      <select
                        value={sizeUnit}
                        onChange={(event) => setSizeUnit(event.target.value)}
                        aria-label="Size unit"
                      >
                        <option>MB</option>
                        <option>KB</option>
                      </select>
                    </div>
                  </label>
                  <div className="split-info-box">
                    This PDF will be split into files no larger than{' '}
                    <strong>
                      {sizeLimit} {sizeUnit}
                    </strong>{' '}
                    each. Pages are kept intact — a single page may exceed the limit.
                  </div>
                  <label className="split-checkbox">
                    <input
                      type="checkbox"
                      checked={allowCompress}
                      onChange={(event) => setAllowCompress(event.target.checked)}
                      title="Compressing files reduces their size to help meet the limit, but may lower quality."
                    />
                    <span title="Compressing files reduces their size to help meet the limit, but may lower quality.">
                      Allow compression
                    </span>
                  </label>
                </div>
              )}
            </div>

            {error && (
              <p className="split-alert is-error" role="alert">
                {error}
              </p>
            )}
            {message && (
              <p className="split-alert is-success" role="status">
                {message}
              </p>
            )}

            <div className="split-actions">
              <button
                type="button"
                className="split-primary"
                onClick={runSplit}
                disabled={!file || busy}
              >
                {primaryLabel}
              </button>
              {file && (
                <button
                  type="button"
                  className="split-reset"
                  onClick={reset}
                  disabled={busy}
                >
                  Remove PDF
                </button>
              )}
            </div>

            <p className="split-privacy">
              PDF contents stay on your device. No upload is sent to a server.
            </p>
          </aside>
        </div>
      </main>

      <Footer
        brand="QuickCraft"
        tagline="Private, fast PDF splitting - right in your browser."
      />

      {zoomPage && fileUrl && (
        <div
          className="split-zoom-overlay"
          onClick={() => setZoomPage(null)}
          role="presentation"
        >
          <div
            className="split-zoom-modal"
            role="dialog"
            aria-modal="true"
            aria-label={`Page ${zoomPage} of ${pageCount}`}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="split-zoom__header">
              <div>
                <span>
                  Page {zoomPage} of {pageCount}
                </span>
                <small>{file?.name}</small>
              </div>
              <button
                type="button"
                className="split-zoom__close"
                onClick={() => setZoomPage(null)}
                title="Close"
                aria-label="Close"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                >
                  <path
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeWidth="2"
                    d="M6 6l12 12M18 6 6 18"
                  />
                </svg>
              </button>
            </div>
            <div className="split-zoom__body">
              <Document file={fileUrl} loading={<div>Loading…</div>}>
                <Page
                  pageNumber={zoomPage}
                  width={Math.max(240, Math.min(800, viewportWidth - 80))}
                  renderAnnotationLayer={false}
                  renderTextLayer={false}
                />
              </Document>
            </div>
            <div className="split-zoom__footer">
              <button
                type="button"
                className="split-zoom__nav"
                disabled={zoomPage <= 1}
                onClick={() => setZoomPage((page) => Math.max(1, page - 1))}
              >
                ← Previous
              </button>
              <span>
                {zoomPage} / {pageCount}
              </span>
              <button
                type="button"
                className="split-zoom__nav"
                disabled={zoomPage >= pageCount}
                onClick={() => setZoomPage((page) => Math.min(pageCount, page + 1))}
              >
                Next →
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}