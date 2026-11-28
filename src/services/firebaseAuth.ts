/**
 * Cliente ligero de Firebase Authentication vía Identity Toolkit REST API (costo $0, 0 dependencias extra).
 * - Personal de Cendis (Jefe / Coordinador): correo y contraseña reales validados por Firebase Auth.
 * - Conductores en ruta (?modo=conductor): sesión anónima automática (auth != null en reglas RTDB).
 * - Nunca expone secretos de administrador (FIREBASE_AUTH_SECRET eliminado del cliente).
 */

const FB_AUTH_STORAGE_KEY = 'rutasjamar_fb_auth_session_v1';

export interface FirebaseAuthSession {
  idToken: string;
  refreshToken: string;
  expiresAt: number; // ms epoch
  uid: string;
  email?: string;
  displayName?: string;
  isAnonymous: boolean;
  rememberMe?: boolean;
}

let inMemorySession: FirebaseAuthSession | null = null;
let refreshInFlight: Promise<string | null> | null = null;
let autoRefreshTimer: any = null;

export function getFirebaseApiKey(): string {
  if (typeof window !== 'undefined' && (window as any).__APP_CONFIG__?.FIREBASE_API_KEY) {
    return String((window as any).__APP_CONFIG__.FIREBASE_API_KEY).trim();
  }
  try {
    if ((import.meta as any).env?.VITE_FIREBASE_API_KEY) {
      return String((import.meta as any).env.VITE_FIREBASE_API_KEY).trim();
    }
  } catch {}
  return '';
}

export function isFirebaseAuthConfigured(): boolean {
  return Boolean(getFirebaseApiKey());
}

function readStoredSession(): FirebaseAuthSession | null {
  if (inMemorySession) return inMemorySession;
  try {
    const raw =
      window.sessionStorage.getItem(FB_AUTH_STORAGE_KEY) ||
      window.localStorage.getItem(FB_AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as FirebaseAuthSession;
    if (parsed && typeof parsed.idToken === 'string' && typeof parsed.expiresAt === 'number') {
      inMemorySession = parsed;
      return parsed;
    }
  } catch {}
  return null;
}

function persistSession(session: FirebaseAuthSession): void {
  inMemorySession = session;
  const serialized = JSON.stringify(session);
  try {
    window.sessionStorage.setItem(FB_AUTH_STORAGE_KEY, serialized);
  } catch {}
  try {
    if (!session.isAnonymous && session.rememberMe) {
      window.localStorage.setItem(FB_AUTH_STORAGE_KEY, serialized);
    } else {
      window.localStorage.removeItem(FB_AUTH_STORAGE_KEY);
    }
  } catch {}
}

export function clearFirebaseAuthSession(): void {
  inMemorySession = null;
  if (autoRefreshTimer) {
    clearInterval(autoRefreshTimer);
    autoRefreshTimer = null;
  }
  try {
    window.sessionStorage.removeItem(FB_AUTH_STORAGE_KEY);
  } catch {}
  try {
    window.localStorage.removeItem(FB_AUTH_STORAGE_KEY);
  } catch {}
}

function mapFirebaseAuthError(code: string): string {
  const clean = String(code || '').toUpperCase();
  if (
    clean.includes('INVALID_LOGIN_CREDENTIALS') ||
    clean.includes('EMAIL_NOT_FOUND') ||
    clean.includes('INVALID_PASSWORD') ||
    clean.includes('INVALID_EMAIL')
  ) {
    return 'Correo o contraseña inválidos. Verifica tus credenciales de Firebase Auth.';
  }
  if (clean.includes('TOO_MANY_ATTEMPTS_TRY_LATER')) {
    return 'Demasiados intentos fallidos. Cuenta bloqueada temporalmente por Firebase; espera unos minutos.';
  }
  if (clean.includes('USER_DISABLED')) {
    return 'Esta cuenta ha sido deshabilitada por el administrador.';
  }
  if (clean.includes('ADMIN_RESTRICTED_OPERATION') || clean.includes('OPERATION_NOT_ALLOWED')) {
    return 'Proveedor de autenticación no habilitado en Firebase Console (habilita Email/Password y Anonymous).';
  }
  return 'No se pudo iniciar sesión con Firebase Auth. Verifica tu conexión e inténtalo de nuevo.';
}

export async function signInWithEmailPassword(
  email: string,
  password: string,
  rememberMe: boolean = true
): Promise<{ success: boolean; user?: string; email?: string; error?: string }> {
  const apiKey = getFirebaseApiKey();
  if (!apiKey) {
    return { success: false, error: 'VITE_FIREBASE_API_KEY no configurada.' };
  }

  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim(),
          password,
          returnSecureToken: true
        })
      }
    );

    const data = await res.json();
    if (!res.ok || !data?.idToken) {
      return {
        success: false,
        error: mapFirebaseAuthError(data?.error?.message)
      };
    }

    const expiresInSec = Number(data.expiresIn) || 3600;
    const rawEmail = String(data.email || email.trim()).toLowerCase();
    const alias = rawEmail.split('@')[0] || 'coordinador';
    const displayLabel =
      data.displayName ||
      (alias === 'jefecendis' || alias.includes('jefe')
        ? 'Jefe Cendis'
        : alias === 'coordinador'
          ? 'Coordinador'
          : alias.replace(/[._-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()));

    persistSession({
      idToken: data.idToken,
      refreshToken: data.refreshToken || '',
      expiresAt: Date.now() + expiresInSec * 1000,
      uid: data.localId || '',
      email: data.email || email.trim(),
      displayName: displayLabel,
      isAnonymous: false,
      rememberMe
    });

    startFirebaseTokenAutoRefresh();
    return { success: true, user: displayLabel, email: data.email || email.trim() };
  } catch {
    return {
      success: false,
      error: 'Error de red al conectar con Firebase Auth. Verifica tu conexión a internet.'
    };
  }
}

export async function signInAnonymouslyForDriver(): Promise<string | null> {
  const apiKey = getFirebaseApiKey();
  if (!apiKey) return null;

  const existing = readStoredSession();
  if (existing && existing.idToken && existing.expiresAt > Date.now() + 120_000) {
    return existing.idToken;
  }

  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ returnSecureToken: true })
      }
    );
    const data = await res.json();
    if (!res.ok || !data?.idToken) {
      console.warn('[Firebase Auth] No se pudo crear sesión anónima:', data?.error?.message || res.status);
      return null;
    }

    const expiresInSec = Number(data.expiresIn) || 3600;
    persistSession({
      idToken: data.idToken,
      refreshToken: data.refreshToken || '',
      expiresAt: Date.now() + expiresInSec * 1000,
      uid: data.localId || '',
      isAnonymous: true,
      rememberMe: false
    });

    startFirebaseTokenAutoRefresh();
    return data.idToken;
  } catch {
    return null;
  }
}

export async function refreshFirebaseIdToken(): Promise<string | null> {
  const apiKey = getFirebaseApiKey();
  const session = readStoredSession();
  if (!apiKey || !session?.refreshToken) return null;

  if (refreshInFlight) return refreshInFlight;

  refreshInFlight = (async () => {
    try {
      const body = new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: session.refreshToken
      });
      const res = await fetch(
        `https://securetoken.googleapis.com/v1/token?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: body.toString()
        }
      );
      const data = await res.json();
      if (!res.ok || !data?.id_token) {
        return null;
      }

      const expiresInSec = Number(data.expires_in) || 3600;
      persistSession({
        ...session,
        idToken: data.id_token,
        refreshToken: data.refresh_token || session.refreshToken,
        expiresAt: Date.now() + expiresInSec * 1000,
        uid: data.user_id || session.uid
      });
      return data.id_token as string;
    } catch {
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

export async function getValidFirebaseIdToken(allowAnonymousFallback = false): Promise<string | null> {
  if (!isFirebaseAuthConfigured()) return null;

  const session = readStoredSession();
  if (session && session.idToken && session.expiresAt > Date.now() + 120_000) {
    return session.idToken;
  }
  if (session?.refreshToken) {
    const refreshed = await refreshFirebaseIdToken();
    if (refreshed) return refreshed;
  }
  if (allowAnonymousFallback) {
    return signInAnonymouslyForDriver();
  }
  return null;
}

/**
 * Lectura síncrona del token JWT vigente en memoria/storage para construir URLs REST de RTDB.
 */
export function getCachedFirebaseIdToken(): string {
  const session = readStoredSession();
  if (!session || !session.idToken) return '';
  if (session.expiresAt <= Date.now() + 30_000) {
    // Disparar renovación en segundo plano
    refreshFirebaseIdToken().catch(() => {});
  }
  return session.expiresAt > Date.now() ? session.idToken : '';
}

export function hasValidFirebaseStaffSession(): boolean {
  const session = readStoredSession();
  if (!session || session.isAnonymous) return false;
  return Boolean(session.idToken && (session.expiresAt > Date.now() || session.refreshToken));
}

export function getFirebaseStaffUserLabel(): string | null {
  const session = readStoredSession();
  if (!session || session.isAnonymous) return null;
  return session.displayName || session.email || null;
}

export function startFirebaseTokenAutoRefresh(): void {
  if (autoRefreshTimer || typeof window === 'undefined') return;
  autoRefreshTimer = setInterval(() => {
    const session = readStoredSession();
    if (session?.refreshToken && session.expiresAt - Date.now() < 15 * 60 * 1000) {
      refreshFirebaseIdToken().catch(() => {});
    }
  }, 5 * 60 * 1000);
}
