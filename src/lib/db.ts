import { auth } from './firebase';

export interface SavedText {
  id: string;
  user_id: string;
  title: string;
  content: string;
  created_at: string;
}

export async function saveText(title: string, content: string) {
  const user = auth.currentUser;
  if (!user) return null;

  try {
    const res = await fetch('/api/db/save', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ uid: user.uid, title, content }),
    });
    
    if (!res.ok) throw new Error('Failed to save text');
    const { data } = await res.json();
    return data as SavedText;
  } catch (error) {
    console.error("Error saving text:", error);
    return null;
  }
}

export async function getRecentTexts() {
  // Try to get current user immediately, otherwise wait for auth state
  let user = auth.currentUser;
  if (!user) {
    await new Promise((resolve) => {
      const unsubscribe = auth.onAuthStateChanged((u) => {
        unsubscribe();
        user = u;
        resolve(u);
      });
    });
  }

  if (!user) return [];

  try {
    const res = await fetch(`/api/db/recent?uid=${user.uid}`);
    if (!res.ok) throw new Error('Failed to fetch recent texts');
    const { data } = await res.json();
    return data as SavedText[];
  } catch (error) {
    console.error("Error fetching recent texts:", error);
    return [];
  }
}
