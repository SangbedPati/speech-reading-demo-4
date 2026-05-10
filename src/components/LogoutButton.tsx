"use client";

import { signOut } from '@/lib/auth';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

export default function LogoutButton() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  const handleLogout = async () => {
    setLoading(true);
    await signOut();
    router.push('/login');
    router.refresh();
  };

  return (
    <button
      onClick={handleLogout}
      disabled={loading}
      className="px-4 py-2 bg-white/5 hover:bg-white/10 text-slate-200 text-sm font-medium rounded-lg transition disabled:opacity-50"
    >
      {loading ? 'Logging out...' : 'Log out'}
    </button>
  );
}
