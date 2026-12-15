import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";

export default function ProtectedRoute({ role, children }) {
  const { user, loading } = useAuth();

  if (loading) {
    return <div className="page-status" role="status">Checking your account…</div>;
  }
  if (!user) {
    return (
      <div className="page-status page-status-panel" role="alert">
        <h1>Log in to continue</h1>
        <p>This page requires a {role} account. Use Log in in the header, then try again.</p>
        <Link className="button button-primary" to="/">Browse deals</Link>
      </div>
    );
  }
  if (user.role !== role) {
    return (
      <div className="page-status page-status-panel" role="alert">
        <h1>Account role required</h1>
        <p>This page is only available to {role}s. You are signed in as a {user.role}.</p>
        <Link className="button button-primary" to="/">Browse deals</Link>
      </div>
    );
  }
  return children;
}
