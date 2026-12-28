/**
 * Inline SVG icon set for the app.
 * Every icon is sized / colored with Tailwind CSS utility classes,
 * so no extra icon dependency is required.
 */

const sharedProps = {
  fill: 'none',
  stroke: 'currentColor',
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': 'true',
};

export function ArrowRightIcon({ className = '', strokeWidth = 2.4 }) {
  return (
    <svg viewBox="0 0 24 24" className={className} strokeWidth={strokeWidth} {...sharedProps}>
      <path d="M4.5 12h14" />
      <path d="m13 6.5 5.5 5.5L13 17.5" />
    </svg>
  );
}

export function DownloadIcon({ className = '', strokeWidth = 2.4 }) {
  return (
    <svg viewBox="0 0 24 24" className={className} strokeWidth={strokeWidth} {...sharedProps}>
      <path d="M12 3.5v11.5" />
      <path d="m7.2 10.7 4.8 4.8 4.8-4.8" />
      <path d="M4.5 20.5h15" />
    </svg>
  );
}

export function UploadIcon({ className = '', strokeWidth = 2.2 }) {
  return (
    <svg viewBox="0 0 24 24" className={className} strokeWidth={strokeWidth} {...sharedProps}>
      <path d="M12 15.5V4" />
      <path d="m7.5 8.5 4.5-4.5 4.5 4.5" />
      <path d="M4.5 14.5v3a3 3 0 0 0 3 3h9a3 3 0 0 0 3-3v-3" />
    </svg>
  );
}

export function PlusIcon({ className = '', strokeWidth = 2.6 }) {
  return (
    <svg viewBox="0 0 24 24" className={className} strokeWidth={strokeWidth} {...sharedProps}>
      <path d="M12 5.5v13" />
      <path d="M5.5 12h13" />
    </svg>
  );
}

export function CheckIcon({ className = '', strokeWidth = 3.2 }) {
  return (
    <svg viewBox="0 0 24 24" className={className} strokeWidth={strokeWidth} {...sharedProps}>
      <path d="m5 12.5 4.5 4.5L19 7" />
    </svg>
  );
}
