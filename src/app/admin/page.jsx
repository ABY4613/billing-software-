'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { AdminDashboard } from '../../components/admin/AdminDashboard.jsx';
import { AdminLogin } from '../../components/admin/AdminLogin.jsx';
import { getAdminSetupStatus, subscribeAdminAuth } from '../../lib/dataService.js';

function AdminPageContent() {
  const searchParams = useSearchParams();
  const initialTab = searchParams.get('tab') || 'overview';
  const [authState, setAuthState] = useState({
    checking: true,
    user: null,
    needsInitialSetup: false,
    cloudReady: true,
    cloudError: '',
  });

  useEffect(() => {
    let mounted = true;

    getAdminSetupStatus().then((setup) => {
      if (!mounted) return;
      setAuthState((s) => ({
        ...s,
        needsInitialSetup: setup.needsInitialSetup,
        cloudReady: setup.cloudReady,
        cloudError: setup.error || '',
      }));
    });

    const unsub = subscribeAdminAuth(({ user, checking }) => {
      if (!mounted) return;
      setAuthState((s) => ({ ...s, user, checking }));
    });

    return () => {
      mounted = false;
      unsub();
    };
  }, []);

  if (authState.checking) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm font-bold text-slate-400">
        Checking Firebase admin session...
      </div>
    );
  }

  if (!authState.user) {
    return (
      <AdminLogin
        needsInitialSetup={authState.needsInitialSetup}
        cloudReady={authState.cloudReady}
        cloudError={authState.cloudError}
        onLoginSuccess={(u) =>
          setAuthState((s) => ({ ...s, user: u, needsInitialSetup: false }))
        }
      />
    );
  }

  return (
    <AdminDashboard
      user={authState.user}
      initialTab={initialTab}
      onLogout={() => setAuthState((s) => ({ ...s, user: null }))}
    />
  );
}

export default function AdminPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center text-sm font-bold text-slate-400">
          Loading admin dashboard...
        </div>
      }
    >
      <AdminPageContent />
    </Suspense>
  );
}
