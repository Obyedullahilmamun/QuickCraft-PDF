
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { QRCodeCanvas, QRCodeSVG } from 'qrcode.react';
import './App.css';

import logoTrsp from './assets/logo_trsp.webp';
import logoBintelFutureTech from './assets/logo_bintel_future_tech.png';
import {
  ArrowRightIcon,
  CheckIcon,
  DownloadIcon,
  PlusIcon,
  UploadIcon,
} from './icons.jsx';

// Logos saved by default in src/assets
const DEFAULT_LOGOS = [
  {
    id: 'logo-trsp',
    name: 'logo_trsp.webp',
    src: logoTrsp,
  },
  {
    id: 'logo-bintel-future-tech',
    name: 'logo_bintel_future_tech.png',
    src: logoBintelFutureTech,
  },
];

// Uploaded logo saved in the browser so it can be re-used after a reload
const CUSTOM_LOGO_STORAGE_KEY = 'qr-studio-custom-logo';

// 2 built-in logos + 3 of your own = 5 logos in total
const MAX_UPLOADED_LOGOS = 3;
const TOTAL_LOGO_LIMIT = DEFAULT_LOGOS.length + MAX_UPLOADED_LOGOS;

// Where the brand logo sits on the QR code.
const LOGO_POSITIONS = [
  { id: 'center', label: 'Center' },
  { id: 'top-left', label: 'Top-left' },
  { id: 'top-right', label: 'Top-right' },
  { id: 'bottom-left', label: 'Bottom-left' },
];

// Smallest quiet zone qrcode.react will draw, in modules
const QR_MARGIN_MODULES = 4;

// Module count assumed before the hidden SVG twin reports the real one
const FALLBACK_MODULE_COUNT = 33;

// Corner logos sit inside the QR module area. qrcode.react excavates the
// modules beneath each logo so the image remains visible.
const CORNER_LOGO_RATIO = 0.13; // corner logo width, share of the canvas

// Centre logo size, as a share of the QR content area
const CENTER_LOGO_RATIO = 0.24;

// One-click color combinations for the preview
const COLOR_PRESETS = [
  { id: 'midnight', name: 'Midnight', fg: '#172554', bg: '#ffffff' },
  { id: 'indigo', name: 'Indigo', fg: '#4f46e5', bg: '#ffffff' },
  { id: 'emerald', name: 'Emerald', fg: '#047857', bg: '#f0fdf4' },
  { id: 'sunset', name: 'Sunset', fg: '#c2410c', bg: '#fff7ed' },
  { id: 'mono', name: 'Mono', fg: '#0f172a', bg: '#f8fafc' },
];

function App() {
  const [url, setUrl] = useState('');
  const [generatedValue, setGeneratedValue] = useState('');
  const [qrColor, setQrColor] = useState('#172554');
  const [bgColor, setBgColor] = useState('#ffffff');
  const [qrSize, setQrSize] = useState(280);
  const [logo, setLogo] = useState(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Uploaded logos: restored from localStorage so they behave like the default ones
  const [customLogos, setCustomLogos] = useState(() => {
    try {
      const saved = localStorage.getItem(CUSTOM_LOGO_STORAGE_KEY);

      if (!saved) return [];

      const parsed = JSON.parse(saved);

      // Support the older single-logo format
      if (Array.isArray(parsed)) return parsed;
      return parsed?.src ? [parsed] : [];
    } catch {
      return [];
    }
  });

  const qrRef = useRef(null);
  const fileInputRef = useRef(null);

  // Hidden SVG twin of the QR code — its viewBox reveals the exact module count
  const qrProbeRef = useRef(null);
  const [qrCellCount, setQrCellCount] = useState(0);

  // Built-in logos the user removed from the library.
  // Session only: a page refresh brings the built-in logos back.
  const [removedDefaultIds, setRemovedDefaultIds] = useState([]);

  // Where the logo is placed on the QR code
  const [logoPosition, setLogoPosition] = useState('center');

  // Always-fresh copy of the saved logos for use inside async callbacks
  const customLogosRef = useRef(customLogos);
  const libraryInputRef = useRef(null);

  // Keep the uploaded logos saved in the browser
  useEffect(() => {
    customLogosRef.current = customLogos;

    if (!customLogos.length) {
      localStorage.removeItem(CUSTOM_LOGO_STORAGE_KEY);
      return;
    }

    try {
      localStorage.setItem(
        CUSTOM_LOGO_STORAGE_KEY,
        JSON.stringify(customLogos),
      );
    } catch {
      // Storage full: the logos still work for this session
    }
  }, [customLogos]);

  // The logo library = built-in logos still visible + the uploaded ones
  const visibleDefaults = DEFAULT_LOGOS.filter(
    (item) => !removedDefaultIds.includes(item.id),
  );

  const libraryLogos = [...visibleDefaults, ...customLogos];
  const isLibraryFull = libraryLogos.length >= TOTAL_LOGO_LIMIT;

  // The canvas only hands back pixels, but qrcode.react positions the logo in
  // pixels measured from the QR *content* area (it draws the quiet zone on
  // top). The hidden SVG twin is rendered with marginSize={0}, so its viewBox
  // ("0 0 N N") is the bare module count - enough to solve the whole layout
  // on the module grid. Layout effect => the corrected values are in place
  // before the canvas is painted.
  useLayoutEffect(() => {
    const svg = qrProbeRef.current;

    if (!generatedValue || !svg) {
      setQrCellCount(0);
      return;
    }

    const viewBox = svg.getAttribute('viewBox');
    const cells = viewBox ? Number(viewBox.trim().split(/\s+/)[2]) : 0;

    if (Number.isFinite(cells) && cells > 0) {
      setQrCellCount((current) => (current === cells ? current : cells));
    }
  }, [generatedValue]);

  // Clean up uploaded image preview URL
  useEffect(() => {
    return () => {
      if (logo?.preview) {
        URL.revokeObjectURL(logo.preview);
      }
    };
  }, [logo]);

  // Generate QR Code
  const handleGenerate = (e) => {
    e.preventDefault();

    setError('');
    setSuccess('');

    if (!url.trim()) {
      setError('Add a link first — we need something to encode.');
      return;
    }

    let formattedUrl = url.trim();

    // Add HTTPS if the user does not enter a protocol
    if (!/^https?:\/\//i.test(formattedUrl)) {
      formattedUrl = `https://${formattedUrl}`;
    }

    try {
      const parsedUrl = new URL(formattedUrl);

      if (
        !['http:', 'https:'].includes(parsedUrl.protocol) ||
        !parsedUrl.hostname.includes('.')
      ) {
        throw new Error('Invalid URL');
      }

      setGeneratedValue(formattedUrl);
      setSuccess('QR code ready — download it as a PNG.');
    } catch {
      setError('That doesn\'t look like a valid URL. Try again.');
    }
  };

  // Shared file checks for both upload paths
  const validateLogoFile = (file) => {
    if (!file.type.startsWith('image/')) {
      return 'Please select a valid image file.';
    }

    if (file.size > 2 * 1024 * 1024) {
      return 'Image size must not exceed 2MB.';
    }

    return '';
  };

  // Drop zone: applies the image to the current QR code only (one-off,
  // nothing is written to the logo library)
  const handleLogoUpload = (e) => {
    const file = e.target.files?.[0];

    if (!file) return;

    setError('');
    setSuccess('');

    const problem = validateLogoFile(file);

    if (problem) {
      setError(problem);
      e.target.value = '';
      return;
    }

    const reader = new FileReader();

    reader.onload = () => {
      setLogo({
        src: String(reader.result),
        name: file.name,
        isOneOff: true,
      });

      setSuccess('Image applied to this QR code — not saved in the library.');
    };

    reader.onerror = () => {
      setError('Could not read the selected image.');
    };

    reader.readAsDataURL(file);

    // Allow picking the same image again
    e.target.value = '';
  };

  // "+ Add" tile: saves the image into the logo library
  const handleAddToLibrary = (e) => {
    const file = e.target.files?.[0];

    if (!file) return;

    setError('');
    setSuccess('');

    if (isLibraryFull) {
      setError(
        `Your logo library is full (${TOTAL_LOGO_LIMIT} logos). Remove one to add another.`,
      );
      e.target.value = '';
      return;
    }

    const problem = validateLogoFile(file);

    if (problem) {
      setError(problem);
      e.target.value = '';
      return;
    }

    const reader = new FileReader();

    reader.onload = () => {
      const src = String(reader.result);

      // Adding a new image never replaces the ones already saved
      const existing = customLogosRef.current.find(
        (item) => item.src === src,
      );

      if (existing) {
        setLogo({ src, name: existing.name, isCustom: true });
        setSuccess('This image is already in your logo library.');
        return;
      }

      const uploaded = {
        id: `custom-logo-${Date.now()}-${Math.random()
          .toString(36)
          .slice(2, 7)}`,
        name: file.name,
        src,
        isCustom: true,
      };

      // Add it to the logo library and select it right away
      setCustomLogos((current) => [...current, uploaded]);
      setLogo({ src, name: file.name, isCustom: true });
      setSuccess('Added to your logo library — pick it any time.');
    };

    reader.onerror = () => {
      setError('Could not read the selected image.');
    };

    reader.readAsDataURL(file);

    // Allow uploading the same image again
    e.target.value = '';
  };

  // Select any logo in the library — built-in or uploaded
  const handleSelectLogo = (item) => {
    setError('');
    setSuccess('');

    setLogo((current) =>
      current?.src === item.src
        ? null
        : {
            src: item.src,
            name: item.name,
            isDefault: !item.isCustom,
            isCustom: Boolean(item.isCustom),
          },
    );
  };

  // Remove any logo from the library without touching the others
  const handleRemoveFromLibrary = (item) => {
    setLogo((current) => (current?.src === item.src ? null : current));

    if (item.isCustom) {
      setCustomLogos((current) =>
        current.filter((saved) => saved.id !== item.id),
      );
    } else {
      setRemovedDefaultIds((current) => [...current, item.id]);
    }

    setError('');
    setSuccess(`${item.name} removed from your library.`);

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  // Remove uploaded logo
  const handleRemoveLogo = () => {
    setLogo(null);

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  // Download QR Code as PNG
  const handleDownload = () => {
    const canvas = qrRef.current?.querySelector('canvas');

    if (!canvas) {
      setError('Generate a QR code first — then you can download it.');
      return;
    }

    const downloadLink = document.createElement('a');

    downloadLink.download = 'my-qr-code.png';
    downloadLink.href = canvas.toDataURL('image/png');

    downloadLink.click();

    setSuccess('Saved to your downloads as a PNG.');
    setError('');
  };

  // Reset application
  const handleReset = () => {
    setUrl('');
    setGeneratedValue('');
    setQrColor('#172554');
    setBgColor('#ffffff');
    setQrSize(280);
    setLogo(null);
    setLogoPosition('center');
    setError('');
    setSuccess('');

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }

    if (libraryInputRef.current) {
      libraryInputRef.current.value = '';
    }
  };

  // Logo positioning and size.
  // imageSettings.x/y are measured from the QR module area, because
  // qrcode.react draws the quiet zone on top of them.
  const moduleCount = qrCellCount > 0 ? qrCellCount : FALLBACK_MODULE_COUNT;

  const marginModules = QR_MARGIN_MODULES;
  const totalCells = moduleCount + marginModules * 2;
  const modulePx = qrSize / totalCells;
  const contentPx = moduleCount * modulePx;

  // Centre logo keeps the classic ~24% of the code
  const centerLogoSize = Math.max(
    24,
    Math.round(contentPx * CENTER_LOGO_RATIO),
  );

  const cornerLogoSize = Math.round(qrSize * CORNER_LOGO_RATIO);
  const cornerEdge = contentPx - cornerLogoSize;

  const logoOffsets = {
    // Dead centre of the code
    center: {
      size: centerLogoSize,
      x: Math.round((contentPx - centerLogoSize) / 2),
      y: Math.round((contentPx - centerLogoSize) / 2),
    },
    // Inside the top-left corner of the QR module area
    'top-left': {
      size: cornerLogoSize,
      x: 0,
      y: 0,
    },
    // Inside the top-right corner of the QR module area
    'top-right': {
      size: cornerLogoSize,
      x: cornerEdge,
      y: 0,
    },
    // Inside the bottom-left corner of the QR module area
    'bottom-left': {
      size: cornerLogoSize,
      x: 0,
      y: cornerEdge,
    },
  };

  const activeLogoOffset =
    logoOffsets[logoPosition] ?? logoOffsets.center;

  const imageSettings = logo
    ? {
        src: logo.src,
        x: activeLogoOffset.x,
        y: activeLogoOffset.y,
        height: activeLogoOffset.size,
        width: activeLogoOffset.size,
        excavate: true,
      }
    : undefined;

  return (
    <div className="app-container">

      {/* Header */}
      <header className="app-header">
        <a href="/" className="brand">
          <span className="brand-icon">⌗</span>
          <span>
            Quick<span className="brand-highlight">Matrix</span>
          </span>
        </a>

        <div className="header-tagline">
          Free · No sign-up · No watermarks
        </div>
      </header>

      {/* Main Content */}
      <main className="main-content">

        <section className="hero-section">

          <h1>
            Make <span>QR Codes</span> That Match Your Brand
          </h1>
        </section>

        <div className="generator-layout">

          {/* Left: Customization Panel */}
          <section className="settings-panel">

            {/* URL Input */}
            <div className="panel-section">
              <div className="section-heading">
                <span className="step-number">01</span>

                <div>
                  <h2>Your Link</h2>
                  <p>Paste any URL and we turn it into a code.</p>
                </div>
              </div>

              <form onSubmit={handleGenerate}>
                <label htmlFor="website-url">
                  Website URL
                </label>

                <div className="url-input-wrapper">
                  <span className="input-icon">↗</span>

                  <input
                    id="website-url"
                    type="text"
                    placeholder="https://example.com"
                    value={url}
                    onChange={(e) => {
                      setUrl(e.target.value);
                      setError('');
                      setSuccess('');
                    }}
                  />
                </div>

                <button type="submit" className="primary-button">
                  Generate QR Code
                  <span className="inline-flex items-center">
                    <ArrowRightIcon className="h-[19px] w-[19px]" />
                  </span>
                </button>
              </form>
            </div>

            <div className="section-divider"></div>

            {/* Logo Upload */}
            <div className="panel-section">
              <div className="section-heading">
                <span className="step-number">02</span>

                <div>
                  <h2>Your Logo</h2>
                  <p>Drop your brand mark onto the code.</p>
                </div>
              </div>

              {/* Logo library — built-in + your own uploads */}
              <div className="logo-library">
                <div className="library-header">
                  <span className="library-title">Logo Library</span>

                  <span className="library-count">
                    {libraryLogos.length} / {TOTAL_LOGO_LIMIT}
                  </span>
                </div>

                <div className="library-row flex flex-wrap items-center gap-3">
                  {libraryLogos.map((item) => {
                    const isActive = logo?.src === item.src;

                    return (
                      <div key={item.id} className="relative">
                        <button
                          type="button"
                          onClick={() => handleSelectLogo(item)}
                          aria-pressed={isActive}
                          aria-label={`Use logo ${item.name}`}
                          title={item.name}
                          className={`relative h-16 w-16 rounded-xl border-2 bg-white p-2 transition duration-200 hover:-translate-y-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 ${
                            isActive
                              ? 'border-indigo-500 shadow-[0_4px_12px_rgba(79,70,229,0.25)]'
                              : 'border-slate-200 hover:border-indigo-300'
                          }`}
                        >
                          <img
                            src={item.src}
                            alt=""
                            className="h-full w-full object-contain"
                          />

                          {isActive && (
                            <span className="absolute -right-1.5 -top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500 text-white ring-2 ring-white">
                              <CheckIcon
                                className="h-2.5 w-2.5"
                                strokeWidth={3.5}
                              />
                            </span>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => handleRemoveFromLibrary(item)}
                          aria-label={`Remove ${item.name} from library`}
                          title={`Remove ${item.name}`}
                          className="absolute -left-1.5 -top-1.5 z-10 flex h-4 w-4 items-center justify-center rounded-full bg-rose-500 text-[11px] font-bold leading-none text-white ring-2 ring-white transition hover:bg-rose-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:ring-offset-1"
                        >
                          ×
                        </button>
                      </div>
                    );
                  })}

                  {/* Add your own logo - hidden once the library is full */}
                  {!isLibraryFull && (
                    <button
                      type="button"
                      onClick={() => libraryInputRef.current?.click()}
                      aria-label="Add your own logo"
                      title="Add your own logo (PNG, JPG, WEBP up to 2MB)"
                      className="flex h-16 w-16 flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-slate-300 bg-white text-slate-400 transition duration-200 hover:-translate-y-0.5 hover:border-indigo-400 hover:text-indigo-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2"
                    >
                      <PlusIcon className="h-4 w-4" strokeWidth={2.6} />

                      <span className="text-[9px] font-bold uppercase tracking-wider">
                        Add
                      </span>
                    </button>
                  )}
                </div>

                {/* File picker for the library only */}
                <input
                  ref={libraryInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={handleAddToLibrary}
                  hidden
                />
              </div>

              {/* One-off dropzone — visually separate from the library above */}
              <span className="block-label">Or upload your own</span>

              <div
                className={`upload-area w-full ${logo ? 'gap-3' : ''}`}
              >
                {logo ? (
                  <div className="uploaded-logo">
                    <img
                      src={logo.src}
                      alt="Selected logo preview"
                    />

                    <div className="uploaded-info">
                      <strong>{logo.name}</strong>
                      <span>
                        {logo.isCustom
                          ? 'In your logo library'
                          : logo.isOneOff
                            ? 'Applied to this QR only'
                            : 'Built-in logo'}
                      </span>
                    </div>

                    <button
                      type="button"
                      className="remove-logo"
                      onClick={handleRemoveLogo}
                      aria-label="Remove logo"
                    >
                      ×
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="upload-icon">
                      <UploadIcon className="h-[22px] w-[22px]" />
                    </div>

                    <strong>Drop your own logo</strong>

                    <p>PNG, JPG or WEBP · up to 2 MB</p>
                  </>
                )}

                <button
                  type="button"
                  className="upload-button"
                  onClick={() => fileInputRef.current?.click()}
                >
                  {logo ? 'Replace image' : 'Browse file'}
                </button>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={handleLogoUpload}
                  hidden
                />
              </div>

              <p className="helper-text">
                {logo
                  ? 'Your logo sits on the code — choose where below.'
                  : 'Select or upload a logo to place it on your code.'}
              </p>

              {/* Logo placement — center or a finder-pattern corner */}
              <div className="position-control">
                <span className="block-label">Logo position</span>

                <div
                  className="position-options"
                  role="group"
                  aria-label="Logo position"
                >
                  {LOGO_POSITIONS.map((position) => (
                    <button
                      key={position.id}
                      type="button"
                      onClick={() => setLogoPosition(position.id)}
                      aria-pressed={logoPosition === position.id}
                      disabled={!logo}
                      className={`position-option${
                        logoPosition === position.id ? ' is-active' : ''
                      }`}
                    >
                      {position.label}
                    </button>
                  ))}
                </div>

                <p className="helper-text position-hint">
                  Top-left, top-right and bottom-left place the logo inside
                  the matching corner of the QR code.
                </p>
              </div>
            </div>

            <div className="section-divider"></div>

            {/* Color Customization */}
            <div className="panel-section">
              <div className="section-heading">
                <span className="step-number">03</span>

                <div>
                  <h2>Colors</h2>
                  <p>Match your brand palette in a couple of clicks.</p>
                </div>
              </div>

              <div className="color-settings">

                <div className="color-control">
                  <label htmlFor="qr-color">
                    Code color
                  </label>

                  <div className="color-picker-wrapper">
                    <input
                      id="qr-color"
                      type="color"
                      value={qrColor}
                      onChange={(e) => setQrColor(e.target.value)}
                    />

                    <span>{qrColor.toUpperCase()}</span>
                  </div>
                </div>

                <div className="color-control">
                  <label htmlFor="bg-color">
                    Background
                  </label>

                  <div className="color-picker-wrapper">
                    <input
                      id="bg-color"
                      type="color"
                      value={bgColor}
                      onChange={(e) => setBgColor(e.target.value)}
                    />

                    <span>{bgColor.toUpperCase()}</span>
                  </div>
                </div>

              </div>

              <div className="color-presets">
                <span className="presets-label">Quick presets</span>

                <div className="preset-list">
                  {COLOR_PRESETS.map((preset) => {
                    const isActive =
                      qrColor === preset.fg && bgColor === preset.bg;

                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          setQrColor(preset.fg);
                          setBgColor(preset.bg);
                          setError('');
                          setSuccess('');
                        }}
                        aria-pressed={isActive}
                        aria-label={`Use the ${preset.name} color preset`}
                        title={`${preset.name} · ${preset.fg.toUpperCase()}`}
                        className={`color-preset${isActive ? ' is-active' : ''}`}
                      >
                        <span
                          className="preset-swatch"
                          style={{
                            background: preset.bg,
                            borderColor: preset.fg,
                          }}
                        >
                          <span style={{ background: preset.fg }} />
                        </span>

                        {preset.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="section-divider"></div>

            {/* Size Customization */}
            <div className="panel-section">
              <div className="section-heading">
                <span className="step-number">04</span>

                <div>
                  <h2>Export Size</h2>
                  <p>Bigger files print sharper - 300 px suits most uses.</p>
                </div>
              </div>

              <div className="size-control">
                <div className="size-label">
                  <label htmlFor="qr-size">Resolution</label>

                  <strong>{qrSize} × {qrSize} px</strong>
                </div>

                <input
                  id="qr-size"
                  type="range"
                  min="180"
                  max="500"
                  step="10"
                  value={qrSize}
                  onChange={(e) => setQrSize(Number(e.target.value))}
                  style={{
                    '--range-progress': `${
                      ((qrSize - 180) / (500 - 180)) * 100
                    }%`,
                  }}
                />

                <div className="range-labels">
                  <span>180 px</span>
                  <span>500 px</span>
                </div>
              </div>
            </div>

          </section>

          {/* Right: QR Code Preview */}
          <section className="preview-panel">

            <div className="preview-header">
              <div>
                <h2>Live Preview</h2>
                <p>Updates the moment you change anything.</p>
              </div>

              <span className="live-badge">
                <span></span>
                LIVE
              </span>
            </div>

            <div className="qr-preview-area">

              {/* Hidden twin of the code — only used to read the module count.
                  marginSize={0} keeps the viewBox equal to the bare n x n grid */}
              {generatedValue && (
                <QRCodeSVG
                  ref={qrProbeRef}
                  value={generatedValue}
                  level="H"
                  marginSize={0}
                  size={qrSize}
                  aria-hidden="true"
                  style={{ display: 'none' }}
                />
              )}

              {generatedValue ? (
                <div className="qr-code-wrapper" ref={qrRef}>
                  <QRCodeCanvas
                    value={generatedValue}
                    size={qrSize}
                    bgColor={bgColor}
                    fgColor={qrColor}
                    level="H"
                    marginSize={marginModules}
                    imageSettings={imageSettings}
                  />
                </div>
              ) : (
                <div className="empty-preview">
                  <div className="empty-qr-icon">
                    <span>⌗</span>
                  </div>

                  <h3>Nothing to preview yet</h3>

                  <p>
                    Add a link on the left and press
                    <strong> Generate QR Code</strong> - your design shows up
                    right here.
                  </p>
                </div>
              )}

            </div>

            {generatedValue && (
              <div className="generated-details">
                <span className="generated-label">
                  Destination URL
                </span>

                <p title={generatedValue}>
                  {generatedValue}
                </p>
              </div>
            )}

            {error && (
              <div className="alert-message error-message" role="alert">
                {error}
              </div>
            )}

            {success && (
              <div className="alert-message success-message" role="status">
                {success}
              </div>
            )}

            <div className="preview-actions">

              <button
                type="button"
                className="download-button"
                onClick={handleDownload}
                disabled={!generatedValue}
              >
                <span className="inline-flex items-center">
                  <DownloadIcon className="h-[18px] w-[18px]" />
                </span>
                Download PNG
              </button>

              <button
                type="button"
                className="reset-button"
                onClick={handleReset}
              >
                Start over
              </button>

            </div>

            <div className="preview-footer">
              <span>✓ Level H error correction</span>
              <span>✓ Print-ready PNG</span>
              <span>✓ No sign-up, no watermark</span>
            </div>

          </section>

        </div>

        {/* Information */}
        <section className="features-section">
          <div>
            <span className="feature-icon">⚡</span>
            <h3>Ready in seconds</h3>
            <p>No queue, no account - generate and download instantly.</p>
          </div>

          <div>
            <span className="feature-icon">✦</span>
            <h3>On-brand every time</h3>
            <p>Your logo, your colors, your size - all in one place.</p>
          </div>

          <div>
            <span className="feature-icon">
              <DownloadIcon className="h-[21px] w-[21px]" />
            </span>
            <h3>Print-ready PNG</h3>
            <p>Level H error correction stays scannable, even small.</p>
          </div>
        </section>

      </main>

      {/* Footer */}
      <footer className="app-footer">
        <p>
          © {new Date().getFullYear()} QuickMatrix. All rights reserved.
        </p>

        <p>Made for fast, beautiful QR codes - right in your browser.</p>
      </footer>

    </div>
  );
}

export default App;