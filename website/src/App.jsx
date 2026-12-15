import { useState } from "react";
import {
  Link,
  NavLink,
  Route,
  Routes,
  useNavigate,
} from "react-router-dom";
import { useAuth } from "./auth/AuthContext";
import ProtectedRoute from "./components/ProtectedRoute";
import BrowseDealsPage from "./pages/BrowseDealsPage";
import AdminPanelPage from "./pages/AdminPanelPage";
import CheckoutPage from "./pages/CheckoutPage";
import FoodDetailsPage from "./pages/FoodDetailsPage";
import ListingFormPage from "./pages/ListingFormPage";
import MyOrdersPage from "./pages/MyOrdersPage";
import OrderConfirmationPage from "./pages/OrderConfirmationPage";
import SearchPage from "./pages/SearchPage";
import SellerDashboardPage from "./pages/SellerDashboardPage";

function AuthModal({ mode, onClose, onSubmit, busy, error, onSwitch }) {
  if (!mode) return null;
  const isSignup = mode === "signup";

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section className="auth-modal" role="dialog" aria-modal="true" aria-labelledby="auth-title">
        <button className="modal-close" onClick={onClose} aria-label="Close dialog">×</button>
        <span className="eyebrow">{isSignup ? "A LITTLE GOOD STARTS HERE" : "WELCOME BACK"}</span>
        <h2 id="auth-title">{isSignup ? "Join the good food movement." : "Good to see you again."}</h2>
        <p className="auth-subtitle">
          {isSignup
            ? "Create your account to reserve food or share a seller listing."
            : "Log in to continue with your Smart Food Saver account."}
        </p>
        {error && <div className="inline-message error-message" role="alert">{error}</div>}
        <form className="auth-form" onSubmit={onSubmit}>
          {isSignup && (
            <>
              <label>Your name
                <input name="name" type="text" autoComplete="name" required maxLength="80" />
              </label>
              <label>I’m joining as
                <select name="role" defaultValue="customer">
                  <option value="customer">Customer — find surplus food</option>
                  <option value="seller">Seller — share surplus food</option>
                </select>
              </label>
            </>
          )}
          <label>Email address
            <input name="email" type="email" autoComplete="email" required />
          </label>
          <label>Password
            <input
              name="password"
              type="password"
              autoComplete={isSignup ? "new-password" : "current-password"}
              minLength="8"
              required
            />
          </label>
          <label className="remember-row">
            <input type="checkbox" name="rememberMe" />
            <span>Remember me for 30 days</span>
          </label>
          <button className="button button-primary auth-submit" disabled={busy}>
            {busy ? "One moment…" : isSignup ? "Create my account" : "Log in"}
          </button>
        </form>
        <p className="auth-switch">
          {isSignup ? "Already part of the good?" : "New to Smart Food Saver?"}{" "}
          <button onClick={onSwitch}>{isSignup ? "Log in" : "Create an account"}</button>
        </p>
      </section>
    </div>
  );
}

function App() {
  const navigate = useNavigate();
  const { user, loading, signIn, signOut } = useAuth();
  const [authMode, setAuthMode] = useState(null);
  const [authError, setAuthError] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  function openAuth(mode) {
    setError("");
    setAuthError("");
    setAuthMode(mode);
  }

  async function handleAuthSubmit(event) {
    event.preventDefault();
    setAuthError("");
    setBusy(true);
    const formData = new FormData(event.currentTarget);
    const values = Object.fromEntries(formData.entries());
    values.rememberMe = formData.has("rememberMe");

    try {
      const path = authMode === "signup" ? "signup" : "login";
      const result = await signIn(path, values);
      setAuthMode(null);
      setNotice(`Welcome${result.user.name ? `, ${result.user.name}` : ""}!`);
      setError("");
    } catch (requestError) {
      setAuthError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleLogout() {
    setError("");
    setNotice("");
    try {
      await signOut();
      setNotice("You have been logged out.");
      navigate("/");
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  return (
    <div className="app-shell" id="top">
      <header className="site-header">
        <Link className="brand" to="/" aria-label="Smart Food Saver home">
          <span className="brand-mark" aria-hidden="true">S</span>
          <span>smart<span className="brand-accent">food</span>saver</span>
        </Link>
        <nav className="main-nav" aria-label="Main navigation">
          <NavLink to="/">Browse deals</NavLink>
          <NavLink to="/search">Search deals</NavLink>
          <Link to="/#how-it-works">How it works</Link>
          {user?.role === "customer" && <NavLink to="/orders">My Orders</NavLink>}
          {user?.role === "seller" && <NavLink to="/seller">Seller dashboard</NavLink>}
          {user?.role === "admin" && <NavLink to="/admin">Admin Panel</NavLink>}
        </nav>
        <div className="header-actions">
          {loading ? (
            <span className="welcome-user">Checking account…</span>
          ) : user ? (
            <>
              <span className="welcome-user">Hi, {user.name.split(" ")[0]}</span>
              <button className="button button-outline button-small" onClick={handleLogout}>Log out</button>
            </>
          ) : (
            <>
              <button className="button button-text button-small" onClick={() => openAuth("login")}>Log in</button>
              <button className="button button-primary button-small" onClick={() => openAuth("signup")}>Join for free</button>
            </>
          )}
        </div>
      </header>

      <main>
        {error && <div className="app-notice error-message" role="alert">{error}</div>}
        {notice && <div className="app-notice success-message" role="status">{notice}</div>}
        <Routes>
          <Route path="/" element={<BrowseDealsPage />} />
          <Route path="/search" element={<SearchPage />} />
          <Route path="/admin" element={
            <ProtectedRoute role="admin"><AdminPanelPage /></ProtectedRoute>
          } />
          <Route path="/deals/:listingId" element={<FoodDetailsPage />} />
          <Route path="/checkout/:listingId" element={
            <ProtectedRoute role="customer"><CheckoutPage /></ProtectedRoute>
          } />
          <Route path="/confirmation/:orderId" element={
            <ProtectedRoute role="customer"><OrderConfirmationPage /></ProtectedRoute>
          } />
          <Route path="/orders" element={
            <ProtectedRoute role="customer"><MyOrdersPage /></ProtectedRoute>
          } />
          <Route path="/seller" element={
            <ProtectedRoute role="seller"><SellerDashboardPage /></ProtectedRoute>
          } />
          <Route path="/seller/listings/new" element={
            <ProtectedRoute role="seller"><ListingFormPage /></ProtectedRoute>
          } />
          <Route path="/seller/listings/:listingId/edit" element={
            <ProtectedRoute role="seller"><ListingFormPage /></ProtectedRoute>
          } />
          <Route path="*" element={
            <div className="page-status page-status-panel">
              <h1>Page not found</h1>
              <p>That Smart Food Saver page does not exist.</p>
              <Link className="button button-primary" to="/">Browse deals</Link>
            </div>
          } />
        </Routes>
      </main>

      <footer className="site-footer">
        <Link className="brand footer-brand" to="/">
          <span className="brand-mark" aria-hidden="true">S</span>
          <span>smart<span className="brand-accent">food</span>saver</span>
        </Link>
        <p>Save Food. Save Money. Reduce Waste.</p>
        <span>Made for a more thoughtful food system.</span>
      </footer>

      <AuthModal
        mode={authMode}
        onClose={() => setAuthMode(null)}
        onSubmit={handleAuthSubmit}
        busy={busy}
        error={authError}
        onSwitch={() => openAuth(authMode === "signup" ? "login" : "signup")}
      />
    </div>
  );
}

export default App;
