export interface AuthenticatedUser {
  user_id?: number;
  full_name: string;
  email: string;
  role: string;
}

export function isAdministrator(user: AuthenticatedUser | null): boolean {
  return user?.role === "admin";
}
