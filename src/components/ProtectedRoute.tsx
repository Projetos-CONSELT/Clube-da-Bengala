import { useEffect, type ReactNode } from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '@/lib/AuthContext';
import UserNotRegisteredError from '@/components/UserNotRegisteredError';
import AccessDenied from '@/components/AccessDenied';
import type { UserRole } from '@/types/database.types';

const DefaultFallback = () => (
  <div className="fixed inset-0 flex items-center justify-center">
    <div className="w-8 h-8 border-4 border-slate-200 border-t-slate-800 rounded-full animate-spin" />
  </div>
);

export interface ProtectedRouteProps {
  fallback?: ReactNode;
  unauthenticatedElement?: ReactNode;
  allowedRoles?: UserRole[];
}

export default function ProtectedRoute({
  fallback = <DefaultFallback />,
  unauthenticatedElement,
  allowedRoles,
}: ProtectedRouteProps) {
  const { isAuthenticated, isLoadingAuth, authChecked, authError, role, checkUserAuth, logout } = useAuth();

  useEffect(() => {
    if (!authChecked && !isLoadingAuth) {
      void checkUserAuth();
    }
  }, [authChecked, isLoadingAuth, checkUserAuth]);

  if (isLoadingAuth || !authChecked) {
    return fallback;
  }

  if (authError?.type === 'user_not_registered') {
    return <UserNotRegisteredError />;
  }

  if (authError?.type === 'user_pending_approval') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
        <div className="max-w-md w-full bg-white border border-amber-200 rounded-2xl shadow-lg p-8 text-center space-y-4">
          <h2 className="text-xl font-bold text-slate-900">Cadastro aguardando aprovação</h2>
          <p className="text-sm text-slate-600">
            Sua conta ainda está pendente de liberação pela equipe do Clube da Bengala. Assim que aprovada, você poderá acessar a plataforma.
          </p>
          <button
            type="button"
            onClick={() => {
              void logout().then(() => window.location.assign('/login'));
            }}
            className="inline-flex items-center justify-center rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-slate-800"
          >
            Sair e voltar ao login
          </button>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return unauthenticatedElement ?? <Navigate to="/login" replace />;
  }

  if (allowedRoles && allowedRoles.length > 0 && role && !allowedRoles.includes(role)) {
    return <AccessDenied />;
  }

  return <Outlet />;
}
