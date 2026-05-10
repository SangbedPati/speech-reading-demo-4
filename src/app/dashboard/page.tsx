"use client";

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import LogoutButton from '@/components/LogoutButton';
import Link from 'next/link';
import type { User } from 'firebase/auth';

export default function DashboardPage() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  useEffect(() => {
    getCurrentUser().then((currentUser) => {
      if (!currentUser) {
        router.push('/login');
      } else {
        setUser(currentUser as User);
        setLoading(false);
      }
    });
  }, [router]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0b0f0d] flex items-center justify-center text-emerald-400">
        Loading...
      </div>
    );
  }

  if (!user) return null;

  return (
    <div className="min-h-screen bg-[#0b0f0d] text-slate-100 p-8">
      <div className="max-w-4xl mx-auto">
        <header className="flex justify-between items-center mb-10 pb-6 border-b border-white/10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-emerald-500 flex items-center justify-center text-black font-black text-xl shadow-md shadow-emerald-500/30">
              SR
            </div>
            <h1 className="text-2xl font-bold">Dashboard</h1>
          </div>
          <div className="flex items-center gap-4">
            <Link href="/" className="text-emerald-400 hover:text-emerald-300 font-medium transition">
              Go to Reader
            </Link>
            <LogoutButton />
          </div>
        </header>

        <main>
          <div className="bg-white/[0.03] border border-white/10 rounded-2xl p-6 shadow-xl mb-8">
            <h2 className="text-xl font-semibold mb-4 text-slate-200">User Information</h2>
            <div className="space-y-3 text-slate-300">
              <p><strong className="text-slate-400 w-24 inline-block">Email:</strong> {user.email}</p>
              <p><strong className="text-slate-400 w-24 inline-block">User ID:</strong> {user.uid}</p>
              <p><strong className="text-slate-400 w-24 inline-block">Last sign in:</strong> {user.metadata.lastSignInTime}</p>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
