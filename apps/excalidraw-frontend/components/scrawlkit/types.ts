export type Route = "home" | "signin" | "signup";
export type OAuthProvider = "github" | "google";
export interface SignInValues { email: string; password: string; remember: boolean }
export interface SignUpValues { name: string; email: string; password: string; workspace: string; terms: boolean }
export interface NavProps { onNavigate: (route: Route) => void }
export interface LandingProps extends NavProps {
  isLoggedIn?: boolean;
  onLogout?: () => void;
  onOpenRoom?: (slug: string) => Promise<void>;
}
export interface AuthProps<T> extends NavProps {
  /** Throw an Error to show its message in the form. */
  onSubmit: (values: T) => Promise<void>;
  onOAuth?: (provider: OAuthProvider) => void;
  onForgotPassword?: (email: string) => void;
  doneAction?: { label: string; onClick: () => void };
}
