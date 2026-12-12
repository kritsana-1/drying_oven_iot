import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { AlertCircle, CheckCircle2, X } from "lucide-react";
import type { ReactNode } from "react";

type NotificationVariant = "success" | "error";

interface Notification {
  id: number;
  message: string;
  variant: NotificationVariant;
}

interface NotificationContextValue {
  notify: (message: string, variant?: NotificationVariant) => void;
}

const NotificationContext = createContext<NotificationContextValue | null>(null);

export function NotificationProvider({ children }: { children: ReactNode }) {
  const [notification, setNotification] = useState<Notification | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const sequence = useRef(0);

  const dismiss = useCallback(() => {
    window.clearTimeout(timer.current);
    timer.current = undefined;
    setNotification(null);
  }, []);

  const notify = useCallback(
    (message: string, variant: NotificationVariant = "success") => {
      window.clearTimeout(timer.current);
      const id = ++sequence.current;
      setNotification({ id, message, variant });
      timer.current = window.setTimeout(() => {
        setNotification((current) => (current?.id === id ? null : current));
        timer.current = undefined;
      }, 3500);
    },
    [],
  );

  useEffect(
    () => () => {
      window.clearTimeout(timer.current);
    },
    [],
  );

  return (
    <NotificationContext.Provider value={{ notify }}>
      {children}
      {notification && (
        <div
          className={`global-notification-banner is-${notification.variant}`}
          role={notification.variant === "error" ? "alert" : "status"}
          aria-live={notification.variant === "error" ? "assertive" : "polite"}
        >
          {notification.variant === "error" ? (
            <AlertCircle size={21} aria-hidden="true" />
          ) : (
            <CheckCircle2 size={21} aria-hidden="true" />
          )}
          <div className="global-notification-copy">
            <strong>
              {notification.variant === "error"
                ? "ดำเนินการไม่สำเร็จ"
                : "ดำเนินการสำเร็จ"}
            </strong>
            <p>{notification.message}</p>
          </div>
          <button
            type="button"
            className="global-notification-close"
            aria-label="ปิดการแจ้งเตือน"
            onClick={dismiss}
          >
            <X size={17} aria-hidden="true" />
          </button>
        </div>
      )}
    </NotificationContext.Provider>
  );
}

export function useNotification(): NotificationContextValue {
  const context = useContext(NotificationContext);
  if (!context) {
    throw new Error("useNotification must be used within a NotificationProvider");
  }
  return context;
}
