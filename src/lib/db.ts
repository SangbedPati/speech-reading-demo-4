import { auth } from './firebase';

export interface SavedText {
  id: string;
  user_id?: string;
  title: string;
  content: string;
  created_at: string;
}

const STORAGE_KEY = 'speedread_recent_texts';

export async function saveText(title: string, content: string) {
  try {
    const newText: SavedText = {
      id: crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(),
      title,
      content,
      created_at: new Date().toISOString(),
    };
    
    // In browser environment
    if (typeof window !== 'undefined') {
      const existing = localStorage.getItem(STORAGE_KEY);
      let texts: SavedText[] = existing ? JSON.parse(existing) : [];
      
      // Add to beginning and keep only top 20
      texts = [newText, ...texts].slice(0, 20);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(texts));
    }
    return newText;
  } catch (error) {
    console.error("Error saving text:", error);
    return null;
  }
}

export async function getRecentTexts() {
  try {
    if (typeof window !== 'undefined') {
      const existing = localStorage.getItem(STORAGE_KEY);
      if (existing) {
        return JSON.parse(existing) as SavedText[];
      }
    }
    return [];
  } catch (error) {
    console.error("Error fetching recent texts:", error);
    return [];
  }
}
