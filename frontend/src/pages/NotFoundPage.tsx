import { Link } from 'react-router'

export function NotFoundPage() {
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <p className="text-primary text-sm font-semibold">404</p>
      <h1 className="mt-2 text-2xl font-semibold">Page not found</h1>
      <p className="text-muted-foreground mt-2">The page you're looking for doesn't exist.</p>
      <Link to="/" className="text-primary mt-6 inline-block text-sm font-medium hover:underline">
        Back to the dashboard
      </Link>
    </div>
  )
}
