import { useState } from "react";
import DashboardPage from "./pages/DashboardPage";
import AuthPage from "./pages/AuthPage";
import AdminControlPage from "./pages/AdminControlPage";
import HistoryPage from "./pages/HistoryPage";
import { isAdministrator, type AuthenticatedUser } from "./lib/auth";
import { GoogleOAuthProvider } from "@react-oauth/google";
import { LogOut, ShieldCheck, UserRound } from "lucide-react";
import {
  NotificationProvider,
  useNotification,
} from "./lib/NotificationContext";

const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;

function AppContent() {
  const { notify } = useNotification();
  const [authOpen, setAuthOpen] = useState(false);
  const [user, setUser] = useState<AuthenticatedUser | null>(null);
  const [activePage, setActivePage] = useState<"dashboard" | "history" | "admin">("dashboard");

  function login(authenticatedUser: AuthenticatedUser, token: string) {
    localStorage.setItem("drying-oven-token", token);
    setUser(authenticatedUser);
    setAuthOpen(false);
    setActivePage("dashboard");
    notify(`เข้าสู่ระบบสำเร็จ ยินดีต้อนรับ ${authenticatedUser.full_name}`);
  }

  function logout() {
    localStorage.removeItem("drying-oven-token");
    setUser(null);
    setAuthOpen(false);
    setActivePage("dashboard");
    notify("ออกจากระบบเรียบร้อยแล้ว");
  }

  function onSelfDemoted() {
    setUser((currentUser) =>
      currentUser ? { ...currentUser, role: "user" } : currentUser,
    );
    setActivePage("dashboard");
    notify("ลดสิทธิ์ผู้ดูแลระบบเรียบร้อยแล้ว");
  }

  return (
    <>
      <header className="top-navigation">
        <div className="top-navigation-inner">
          <div className="app-brand">
            <img
              className="app-brand-mark"
              src="/IOT_LOGO.svg"
              alt="Smart Drying Chamber"
            />
            <span>
              <strong>ตู้อบแห้งอัจฉริยะ</strong>
              <small>Smart Drying Oven</small>
            </span>
          </div>
          <nav className="app-navigation-tabs" aria-label="เมนูหลัก">
            <button
              type="button"
              className={activePage === "dashboard" ? "is-active" : ""}
              aria-current={activePage === "dashboard" ? "page" : undefined}
              onClick={() => {
                setAuthOpen(false);
                setActivePage("dashboard");
              }}
            >
              แดชบอร์ด
            </button>
            <button
              type="button"
              className={activePage === "history" ? "is-active" : ""}
              aria-current={activePage === "history" ? "page" : undefined}
              onClick={() => {
                setAuthOpen(false);
                setActivePage("history");
              }}
            >
              ประวัติการอบ
            </button>
            {isAdministrator(user) && (
              <button
                type="button"
                className={activePage === "admin" ? "is-active" : ""}
                aria-current={activePage === "admin" ? "page" : undefined}
                onClick={() => {
                  setAuthOpen(false);
                  setActivePage("admin");
                }}
              >
                <ShieldCheck size={16} /> ผู้ดูแลระบบ
              </button>
            )}
          </nav>
          {user ? (
            <div className="auth-nav-user">
              <span className="auth-nav-identity" title={user.email}>
                <UserRound size={15} />
                {user.full_name}
              </span>
              <button className="login-button auth-logout-button" type="button" onClick={logout}>
                <LogOut size={15} /> ออกจากระบบ
              </button>
            </div>
          ) : (
            <button className="login-button auth-login-button" type="button" onClick={() => setAuthOpen(true)}>
              เข้าสู่ระบบ
            </button>
          )}
        </div>
      </header>
      {authOpen ? (
        googleClientId ? (
          <GoogleOAuthProvider clientId={googleClientId}>
            <AuthPage
              onLogin={login}
              onBackToDashboard={() => {
                setAuthOpen(false);
                setActivePage("dashboard");
              }}
              googleLoginEnabled
            />
          </GoogleOAuthProvider>
        ) : (
          <AuthPage
            onLogin={login}
            onBackToDashboard={() => {
              setAuthOpen(false);
              setActivePage("dashboard");
            }}
            googleLoginEnabled={false}
          />
        )
      ) : (
        activePage === "dashboard" ? <DashboardPage /> : activePage === "history" ? (
          <HistoryPage />
        ) : (
          isAdministrator(user) ? (
            <AdminControlPage
              userId={user?.user_id}
              onSelfDemoted={onSelfDemoted}
            />
          ) : <DashboardPage />
        )
      )}
    </>
  );
}

function App() {
  return (
    <NotificationProvider>
      <AppContent />
    </NotificationProvider>
  );
}

export default App;
