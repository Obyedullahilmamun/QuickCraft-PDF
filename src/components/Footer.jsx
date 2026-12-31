export default function Footer({
  brand = 'QuickCraft',
  tagline = 'Fast, private browser tools — no sign-up required.',
}) {
  return (
    <footer className="app-footer">
      <p>
        © {new Date().getFullYear()} {brand}. All rights reserved.
      </p>
      <p>{tagline}</p>
    </footer>
  );
}
