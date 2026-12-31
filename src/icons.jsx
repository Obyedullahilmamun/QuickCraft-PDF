/**
 * Inline SVG icon set for the app.
 * Every icon is sized / colored with CSS or Tailwind utility classes,
 * so no extra icon dependency is required.
 */

const sharedProps = {
  fill: 'none',
  stroke: 'currentColor',
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': 'true',
};

export function ScissorsIcon({ className = '', strokeWidth = 2 }) {
  return (
    <svg viewBox="0 0 24 24" className={className} strokeWidth={strokeWidth} {...sharedProps}>
      <circle cx="6.5" cy="7" r="2.75" />
      <circle cx="6.5" cy="17" r="2.75" />
      <path d="M8.8 8.7 20 17" />
      <path d="M8.8 15.3 20 7" />
    </svg>
  );
}
