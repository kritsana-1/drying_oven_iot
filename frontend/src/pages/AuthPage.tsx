import { useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Circle,
  Eye,
  EyeOff,
  KeyRound,
  LoaderCircle,
} from "lucide-react";
import type { FormEvent } from "react";
import { GoogleLogin, type CredentialResponse } from "@react-oauth/google";
import { apiRequest } from "../lib/api";
import type { AuthenticatedUser } from "../lib/auth";
import { useNotification } from "../lib/NotificationContext";

type AuthView = "login" | "register" | "reset";

interface AuthPageProps {
  onLogin: (
    user: AuthenticatedUser,
    token: string,
  ) => void;
  onBackToDashboard: () => void;
  googleLoginEnabled: boolean;
}

const googleBrowserHelp =
  "กรุณาเปิดลิงก์ในเบราว์เซอร์ Chrome หรือ Safari เพื่อเข้าสู่ระบบด้วย Google";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseGoogleAuthResponse(value: unknown): {
  token: string;
  user: AuthenticatedUser;
} {
  if (!isRecord(value) || typeof value.token !== "string" || !value.token.trim()) {
    throw new Error("เซิร์ฟเวอร์ส่งข้อมูลยืนยันตัวตนไม่ครบถ้วน");
  }
  const user = value.user;
  if (
    !isRecord(user) ||
    typeof user.user_id !== "number" ||
    !Number.isSafeInteger(user.user_id) ||
    typeof user.full_name !== "string" ||
    typeof user.email !== "string" ||
    typeof user.role !== "string" ||
    !user.role.trim()
  ) {
    throw new Error("เซิร์ฟเวอร์ส่งข้อมูลบัญชีไม่ครบถ้วน");
  }
  return {
    token: value.token,
    user: {
      user_id: user.user_id,
      full_name: user.full_name,
      email: user.email,
      role: user.role,
    },
  };
}

function AuthPage({ onLogin, onBackToDashboard, googleLoginEnabled }: AuthPageProps) {
  const { notify } = useNotification();
  const [view, setView] = useState<AuthView>("login");
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [requestError, setRequestError] = useState("");
  const [resetSent, setResetSent] = useState(false);
  const [registrationSent, setRegistrationSent] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const passwordRequirements = [
    { label: "ความยาวอย่างน้อย 8 ตัวอักษร", valid: password.length >= 8 },
    { label: "มีตัวอักษรพิมพ์ใหญ่ อย่างน้อย 1 ตัว", valid: /[A-Z]/.test(password) },
    { label: "มีตัวอักษรพิมพ์เล็ก อย่างน้อย 1 ตัว", valid: /[a-z]/.test(password) },
    { label: "มีตัวเลข อย่างน้อย 1 ตัว", valid: /[0-9]/.test(password) },
    {
      label: "มีอักขระพิเศษ อย่างน้อย 1 ตัว",
      valid: /[!@#$%^&*(),.?":{}|<>_\-+=]/.test(password),
    },
  ];
  const passwordRequirementsMet = passwordRequirements.every((requirement) => requirement.valid);

  function switchView(nextView: AuthView) {
    setView(nextView);
    setPassword("");
    setConfirmPassword("");
    setNewPassword("");
    setPasswordError("");
    setRequestError("");
    setResetSent(false);
    setRegistrationSent(false);
  }

  async function submitGoogleLogin(result: CredentialResponse) {
    setLoading(true);
    setRequestError("");
    try {
      if (typeof result?.credential !== "string" || !result.credential.trim()) {
        throw new Error(googleBrowserHelp);
      }

      const response: unknown = await apiRequest<unknown>("/auth/google", {
        method: "POST",
        body: JSON.stringify({ id_token: result.credential }),
      });
      const authenticated = parseGoogleAuthResponse(response);
      onLogin(authenticated.user, authenticated.token);
    } catch (error) {
      const detail = error instanceof Error ? error.message : "กรุณาลองอีกครั้ง";
      const message = detail.includes(googleBrowserHelp)
        ? detail
        : `เข้าสู่ระบบด้วย Google ไม่สำเร็จ: ${detail} ${googleBrowserHelp}`;
      setRequestError(message);
      notify(message, "error");
    } finally {
      setLoading(false);
    }
  }

  async function submitLogin(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (event && !event.currentTarget.reportValidity()) return;

    setLoading(true);
    setRequestError("");
    try {
      const result = await apiRequest<{
        token: string;
        user: AuthenticatedUser;
      }>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      onLogin(result.user, result.token);
    } catch (error) {
      const message = error instanceof Error ? error.message : "เข้าสู่ระบบไม่สำเร็จ";
      setRequestError(message);
      notify(message, "error");
    } finally {
      setLoading(false);
    }
  }

  async function submitRegistration(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPasswordError("");
    if (!event.currentTarget.reportValidity()) return;
    if (password !== confirmPassword) {
      const message = "รหัสผ่านไม่ตรงกัน กรุณาตรวจสอบอีกครั้ง";
      setPasswordError(message);
      notify(message, "error");
      return;
    }

    setLoading(true);
    setRequestError("");
    try {
      await apiRequest("/auth/register", {
        method: "POST",
        body: JSON.stringify({
          email,
          password,
          confirm_password: confirmPassword,
          full_name: fullName,
        }),
      });
      setPassword("");
      setConfirmPassword("");
      switchView("login");
      setRegistrationSent(true);
      notify("สร้างบัญชีเรียบร้อยแล้ว กรุณาเข้าสู่ระบบ");
    } catch (error) {
      const message = error instanceof Error ? error.message : "สร้างบัญชีไม่สำเร็จ";
      setRequestError(message);
      notify(message, "error");
    } finally {
      setLoading(false);
    }
  }

  async function submitReset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!event.currentTarget.reportValidity()) return;

    setLoading(true);
    setResetSent(false);
    setRequestError("");
    try {
      await apiRequest("/auth/reset-password", {
        method: "POST",
        body: JSON.stringify({
          email,
          current_password: password || undefined,
          new_password: newPassword,
        }),
      });
      setResetSent(true);
      notify("เปลี่ยนรหัสผ่านเรียบร้อยแล้ว");
    } catch (error) {
      const message = error instanceof Error ? error.message : "รีเซ็ตรหัสผ่านไม่สำเร็จ";
      setRequestError(message);
      notify(message, "error");
    } finally {
      setLoading(false);
    }
  }

  const heading = view === "login"
    ? {
        title: "เข้าสู่ระบบ",
        description: "ยืนยันตัวตนเพื่อเข้าใช้งานระบบตู้อบแห้งอัจฉริยะ",
      }
    : view === "register"
      ? {
          title: "สร้างบัญชี",
          description: "ลงทะเบียนบัญชีเพื่อเข้าใช้งานระบบตู้อบแห้งอัจฉริยะ",
        }
      : {
          title: "รีเซ็ตรหัสผ่าน",
        description: "บัญชีที่เคยกำหนดรหัสผ่านต้องยืนยันรหัสผ่านปัจจุบันก่อนเปลี่ยน",
        };

  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="auth-title">
        <div className="auth-brand">
          <img
            className="auth-brand-mark"
            src="/IOT_LOGO.svg"
            alt=""
          />
          <strong>ตู้อบแห้งอัจฉริยะ</strong>
          <span>Smart Drying Oven</span>
        </div>

        {view === "reset" && (
          <span className="auth-view-icon"><KeyRound size={20} /></span>
        )}
        <h1 id="auth-title" className="auth-title">{heading.title}</h1>
        <p className="auth-description">{heading.description}</p>

        {view === "login" && (
          <>
            {googleLoginEnabled ? (
              <div className="google-login-wrap">
                <GoogleLogin
                  onSuccess={(result) => {
                    void submitGoogleLogin(result).catch((error: unknown) => {
                      const detail = error instanceof Error ? error.message : "กรุณาลองอีกครั้ง";
                      const message = `เข้าสู่ระบบด้วย Google ไม่สำเร็จ: ${detail} ${googleBrowserHelp}`;
                      setRequestError(message);
                      notify(message, "error");
                      setLoading(false);
                    });
                  }}
                  onError={() => {
                    const message = googleBrowserHelp;
                    setLoading(false);
                    setRequestError(message);
                    notify(message, "error");
                  }}
                  text="signin_with"
                  shape="rectangular"
                  size="large"
                  width="100%"
                  logo_alignment="left"
                />
                {loading && (
                  <p className="google-login-loading" role="status" aria-live="polite">
                    <LoaderCircle className="auth-spinner" size={16} />
                    กำลังเชื่อมต่อเซิร์ฟเวอร์...
                  </p>
                )}
              </div>
            ) : (
              <p className="auth-inline-error" role="alert">
                ยังไม่ได้ตั้งค่า Google OAuth Client ID
              </p>
            )}
            {requestError && (
              <p className="auth-inline-error auth-google-error" role="alert">
                {requestError}
              </p>
            )}
            <div className="auth-divider"><span>หรือเข้าสู่ระบบด้วยอีเมล</span></div>
            <form className="auth-form" onSubmit={(event) => void submitLogin(event)}>
              <label className="auth-field">
                <span>อีเมล (Email) <span className="required-asterisk">*</span></span>
                <input
                  type="email"
                  autoComplete="email"
                  placeholder="example@domain.com"
                  value={email}
                  onChange={(event) => setEmail(event.currentTarget.value)}
                  required
                />
              </label>
              <div className="auth-field">
                <span className="auth-label-row">
                  <label htmlFor="login-password">รหัสผ่าน (Password) <span className="required-asterisk">*</span></label>
                  <button type="button" className="auth-text-link" onClick={() => switchView("reset")}>
                    ลืมรหัสผ่าน?
                  </button>
                </span>
                <span className="auth-password-wrap">
                  <input
                    id="login-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    placeholder="••••••••"
                    value={password}
                    onChange={(event) => setPassword(event.currentTarget.value)}
                    required
                  />
                  <button
                    type="button"
                    className="password-toggle"
                    aria-label={showPassword ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"}
                    onClick={() => setShowPassword((shown) => !shown)}
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </span>
              </div>
              {registrationSent && (
                <div className="auth-success" role="status">
                  <CheckCircle2 size={17} />
                  <span>สร้างบัญชีเรียบร้อยแล้ว กรุณาเข้าสู่ระบบ</span>
                </div>
              )}
              <button className="auth-submit" type="submit" disabled={loading}>
                {loading && <LoaderCircle className="auth-spinner" size={17} />}
                เข้าสู่ระบบ
              </button>
            </form>
            <p className="auth-switch">
              ยังไม่มีบัญชีผู้ใช้งาน?{" "}
              <button type="button" className="auth-text-link" onClick={() => switchView("register")}>
                สร้างบัญชีใหม่
              </button>
            </p>
          </>
        )}

        {view === "register" && (
          <>
            <form className="auth-form register-form" onSubmit={(event) => void submitRegistration(event)}>
              <label className="auth-field">
                <span>ชื่อ-นามสกุล (Full Name) <span className="required-asterisk">*</span></span>
                <input
                  type="text"
                  autoComplete="name"
                  placeholder="เช่น สมชาย ใจดี"
                  value={fullName}
                  onChange={(event) => setFullName(event.currentTarget.value)}
                  required
                  maxLength={100}
                />
              </label>
              <label className="auth-field">
                <span>บัญชีอีเมล (Email) <span className="required-asterisk">*</span></span>
                <input
                  type="email"
                  autoComplete="email"
                  placeholder="example@gmail.com"
                  value={email}
                  onChange={(event) => setEmail(event.currentTarget.value)}
                  required
                  maxLength={100}
                />
              </label>
              <div className="auth-field">
                <label htmlFor="register-password">รหัสผ่าน (Password) <span className="required-asterisk">*</span></label>
                <span className="auth-password-wrap">
                  <input
                    id="register-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    placeholder="กำหนดรหัสผ่านให้ครบทุกเงื่อนไข"
                    value={password}
                    onChange={(event) => {
                      const nextPassword = event.currentTarget.value;
                      setPassword(nextPassword);
                      setPasswordError(
                        confirmPassword && nextPassword !== confirmPassword
                          ? "รหัสผ่านไม่ตรงกัน กรุณาตรวจสอบอีกครั้ง"
                          : "",
                      );
                    }}
                    required
                    maxLength={128}
                  />
                  <button
                    type="button"
                    className="password-toggle"
                    aria-label={showPassword ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"}
                    onClick={() => setShowPassword((shown) => !shown)}
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </span>
                <div className="password-strength-checklist" aria-label="เงื่อนไขความปลอดภัยของรหัสผ่าน">
                  {passwordRequirements.map((requirement) => (
                    <span
                      className={requirement.valid ? "is-valid" : ""}
                      key={requirement.label}
                    >
                      {requirement.valid ? <CheckCircle2 size={14} /> : <Circle size={14} />}
                      {requirement.label}
                    </span>
                  ))}
                </div>
              </div>
              <div className="auth-field">
                <label htmlFor="confirm-password">ยืนยันรหัสผ่าน (Confirm Password) <span className="required-asterisk">*</span></label>
                <span className="auth-password-wrap">
                  <input
                    id="confirm-password"
                    type={showConfirmPassword ? "text" : "password"}
                    autoComplete="new-password"
                    placeholder="กรอกรหัสผ่านอีกครั้ง"
                    value={confirmPassword}
                    onChange={(event) => {
                      const nextConfirmPassword = event.currentTarget.value;
                      setConfirmPassword(nextConfirmPassword);
                      setPasswordError(
                        nextConfirmPassword && nextConfirmPassword !== password
                          ? "รหัสผ่านไม่ตรงกัน กรุณาตรวจสอบอีกครั้ง"
                          : "",
                      );
                    }}
                    required
                  />
                  <button
                    type="button"
                    className="password-toggle"
                    aria-label={showConfirmPassword ? "ซ่อนรหัสผ่านที่ยืนยัน" : "แสดงรหัสผ่านที่ยืนยัน"}
                    onClick={() => setShowConfirmPassword((shown) => !shown)}
                  >
                    {showConfirmPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </span>
                {passwordError && <span className="auth-inline-error" role="alert">{passwordError}</span>}
              </div>
                {requestError && <p className="auth-inline-error" role="alert">{requestError}</p>}
              <button
                className="auth-submit"
                type="submit"
                disabled={
                  loading ||
                  !passwordRequirementsMet ||
                  !confirmPassword ||
                  password !== confirmPassword
                }
              >
                {loading && <LoaderCircle className="auth-spinner" size={17} />}
                สร้างบัญชี
              </button>
            </form>
            <p className="auth-switch">
              มีบัญชีผู้ใช้งานอยู่แล้ว?{" "}
              <button type="button" className="auth-text-link" onClick={() => switchView("login")}>
                กลับไปเข้าสู่ระบบ
              </button>
            </p>
          </>
        )}

        {view === "reset" && (
          <>
            <form className="auth-form reset-form" onSubmit={(event) => void submitReset(event)}>
              <label className="auth-field">
                <span>อีเมลที่ลงทะเบียน (Email) <span className="required-asterisk">*</span></span>
                <input
                  type="email"
                  autoComplete="email"
                  placeholder="example@domain.com"
                  value={email}
                  onChange={(event) => {
                    setEmail(event.currentTarget.value);
                    setResetSent(false);
                  }}
                  required
                />
              </label>
              <label className="auth-field">
                <span>รหัสผ่านปัจจุบัน (Current Password) <span className="required-asterisk">*</span></span>
                <input
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.currentTarget.value)}
                  required
                />
              </label>
              <label className="auth-field">
                <span>รหัสผ่านใหม่ (New Password) <span className="required-asterisk">*</span></span>
                <input
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.currentTarget.value)}
                  required
                />
              </label>
              {requestError && <p className="auth-inline-error" role="alert">{requestError}</p>}
              <button className="auth-submit" type="submit" disabled={loading}>
                {loading && <LoaderCircle className="auth-spinner" size={17} />}
                ตั้งรหัสผ่าน
              </button>
            </form>
            {resetSent && (
              <div className="auth-success" role="status">
                <CheckCircle2 size={17} />
                <span>เปลี่ยนรหัสผ่านเรียบร้อยแล้ว กรุณาเข้าสู่ระบบด้วยรหัสผ่านใหม่</span>
              </div>
            )}
            <button className="auth-back-link" type="button" onClick={() => switchView("login")}>
              <ArrowLeft size={14} /> กลับไปหน้าเข้าสู่ระบบ
            </button>
          </>
        )}
      </section>
      <button className="auth-dashboard-link" type="button" onClick={onBackToDashboard}>
        ← กลับหน้าแดชบอร์ด
      </button>
    </main>
  );
}

export default AuthPage;
