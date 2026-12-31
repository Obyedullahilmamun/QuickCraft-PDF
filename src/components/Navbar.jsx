import { Link } from 'react-router-dom';
import { ScissorsIcon } from '../icons.jsx';

export default function Navbar({
  brandPrefix = 'Quick',
  brandHighlight = 'Craft',
  BrandIcon = ScissorsIcon,
}) {
  return (
    <header className="app-header">
      <Link to="/" className="brand" aria-label={`${brandPrefix}${brandHighlight} Home`}>
        <span className="brand-icon">
          <BrandIcon className="h-[20px] w-[20px]" strokeWidth={2.2} />
        </span>
        <span>
          {brandPrefix}
          <span className="brand-highlight">{brandHighlight}</span>
        </span>
      </Link>
    </header>
  );
}
