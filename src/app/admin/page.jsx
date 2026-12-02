'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { AdminDashboard } from '../../components/admin/AdminDashboard.jsx';
import { AdminLogin } from '../../components/admin/AdminLogin.jsx';

function AdminPageContent() {
  const searchParams = useSearchParams();
  const initialTab = searchParams.get('tab') || 'overview';
  const [authState, setAuthState] = useState({
    checking: true,
    user: null,
    needsInitialSetup: false,
    dbConfigured: true,
    storageMode: 'local',
  });

  useEffect(() => {
    let active = true;
    fetch('/api/auth/me', { cache: 'no-store' })
      .then(async (res) => {
        if (!active) return;
        if (res.ok) {
          const data = await res.json();
          setAuthState({
            checking: false,
            user: data.authenticated ? data.user || null : null,
            needsInitialSetup: Boolean(data.needsInitialSetup),
            dbConfigured: data.dbConfigured !== false,
            storageMode: data.storageMode || 'local',
          });
        } else {
          setAuthState((s) => ({ ...s, checking: false, user: null }));
        }
      })
      .catch(() => {
        if (active) setAuthState((s) => ({ ...s, checking: false, user: null }));
      });
    return () => {
      active = false;
    };
  }, []);

  if (authState.checking) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm font-bold text-slate-400">
        Checking admin session...
      </div>
    );
  }

  if (!authState.user) {
    return (
      <AdminLogin
        needsInitialSetup={authState.needsInitialSetup}
        dbConfigured={authState.dbConfigured}
        storageMode={authState.storageMode}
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
