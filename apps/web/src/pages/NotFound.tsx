import { Link } from 'react-router';

export function NotFoundPage() {
  return (
    <div className="space-y-3 py-16 text-center">
      <h1 className="text-3xl font-bold">Page not found</h1>
      <Link to="/" className="text-brand-700">Back to Bridge</Link>
    </div>
  );
}
