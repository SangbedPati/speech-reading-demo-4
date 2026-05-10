"use client";

import { useState } from 'react';
import { sendPasswordReset } from '@/lib/auth';
import Link from 'next/link';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const { error } = await sendPasswordReset(email);

    if (error) {
      setError(error.message);
    } else {
      setSuccess(true);
    }
    setLoading(false);
  };

  return (
    <div className="min-h-screen flex flex-col justify-center bg-[#0b0f0d] p-4">
      <div className="w-full max-w-md mx-auto p-6 bg-white/[0.03] border border-white/10 rounded-2xl shadow-xl">
        <h2 className="text-2xl font-bold text-center text-slate-100 mb-6">Reset Password</h2>
        
        {success ? (
          <div className="text-center">
            <p className="text-emerald-400 mb-6">Password reset instructions sent to {email}.</p>
            <Link href="/login" className="text-emerald-400 hover:text-emerald-300 font-medium transition">
              Return to login
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="p-3 bg-red-500/10 border border-red-500/50 rounded-lg text-red-400 text-sm">
                {error}
              </div>
            )}
            
            <div>
              <label className="block text-sm font-medium text-slate-300 mb-1" htmlFor="email">
                Email
              </label>
              <input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-4 py-2 bg-black/20 border border-white/10 rounded-lg focus:outline-none focus:border-emerald-500/60 text-slate-100"
                required
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 bg-emerald-500 hover:bg-emerald-400 text-black font-semibold rounded-lg transition disabled:opacity-50 mt-4"
            >
              {loading ? 'Sending...' : 'Send Reset Instructions'}
            </button>
            
            <p className="mt-6 text-center text-sm">
              <Link href="/login" className="text-slate-400 hover:text-white transition">
                Back to login
              </Link>
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
