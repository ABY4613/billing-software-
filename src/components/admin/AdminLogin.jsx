'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Lock, ShieldCheck, UserPlus } from 'lucide-react';
import { HondaTechLogo } from '../HondaTechLogo.jsx';
import { setupInitialAdmin, signInAdmin } from '../../lib/dataService.js';

export function AdminLogin({
  needsInitialSetup = false,
  cloudReady = true,
  cloudError = '',
  onLoginSuccess,
}) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [forceSignInMode, setForceSignInMode] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const isSetupView = needsInitialSetup && !forceSignInMode;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (isSetupView && password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      const user = isSetupView
        ? await setupInitialAdmin(email, password)
        : await signInAdmin(email, password);
      onLoginSuccess(user);
    } catch (err) {
      setError(err?.message || 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-10">
      <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-2xl p-6 sm:p-8 shadow-2xl relative overflow-hidden">
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-amber-500 via-red-600 to-amber-500" />

        <div className="flex flex-col items-center text-center mb-6">
          <HondaTechLogo shopName="HONDA TECH" />
          <div className="mt-4 inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-amber-400 bg-amber-500/10 border border-amber-500/30 px-3 py-1 rounded-full">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>
              {isSetupView ? 'First-Time Admin Setup' : 'Secure Firebase Admin Access'}
            </span>
          </div>
          <h1 className="text-2xl font-extrabold text-white mt-2">HONDA TECH Admin</h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            {isSetupView
              ? 'Create your workshop admin email and password (one-time setup).'
              : 'Sign in to manage invoices, customers, services, settings, and backups.'}
          </p>
        </div>

        {!cloudReady && (
          <div className="mb-4 px-3.5 py-2.5 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-200 text-xs space-y-1.5">
            <div className="font-bold">Firebase Setup Required (Free Spark Tier):</div>
            <p>{cloudError || 'Enable Firestore Database & Email/Password Auth in Firebase Console.'}</p>
            <a
              href="https://console.firebase.google.com/project/billing-software-c543c/firestore"
              target="_blank"
              rel="noreferrer"
              className="inline-block underline text-amber-300 font-bold"
            >
              Open Firebase Console (billing-software-c543c) →
            </a>
          </div>
        )}

        {error && (
          <div className="mb-4 px-3.5 py-2.5 rounded-xl bg-red-950/60 border border-red-700/60 text-red-200 text-xs sm:text-sm font-semibold">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-1.5">
              Admin Email
            </label>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="e.g. hondatech@gmail.com"
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-white focus:outline-none focus:border-amber-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-1.5">
              Password {isSetupView ? '(min 8 chars)' : ''}
            </label>
            <input
              type="password"
              required
              minLength={isSetupView ? 8 : 1}
              autoComplete={isSetupView ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-white focus:outline-none focus:border-amber-500"
            />
          </div>

          {isSetupView && (
            <div>
              <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-1.5">
                Confirm Password
              </label>
              <input
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter password"
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-white focus:outline-none focus:border-amber-500"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={loading || !cloudReady}
            className="w-full flex items-center justify-center gap-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black py-3 rounded-xl transition cursor-pointer disabled:opacity-50"
          >
            {isSetupView ? <UserPlus className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
            <span>
              {loading
                ? 'Please wait...'
                : isSetupView
                  ? 'Create Admin Account'
                  : 'Sign In to Dashboard'}
            </span>
          </button>

          {needsInitialSetup && cloudReady && (
            <div className="text-center">
              <button
                type="button"
                onClick={() => {
                  setForceSignInMode((v) => !v);
                  setError('');
                }}
                className="text-xs font-semibold text-amber-400 hover:underline cursor-pointer"
              >
                {forceSignInMode
                  ? 'Need to create a new admin account? Switch to Setup'
                  : 'Already created an account in Firebase? Sign in instead'}
              </button>
            </div>
          )}
        </form>

        <div className="mt-5 pt-4 border-t border-slate-800 text-center">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-400 hover:text-amber-400 transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Main Billing Counter</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
