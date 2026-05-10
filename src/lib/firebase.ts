import { initializeApp, getApps } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getAnalytics } from "firebase/analytics";

const firebaseConfig = {
  apiKey: "AIzaSyAb-CbKKEsDRSxMPLGTyr4LUWYyMu1qVLE",
  authDomain: "to-do-discipline.firebaseapp.com",
  projectId: "to-do-discipline",
  storageBucket: "to-do-discipline.firebasestorage.app",
  messagingSenderId: "278333543476",
  appId: "1:278333543476:web:348e9948ef5e1fcc7fa661",
  measurementId: "G-KZC4R6H8HC"
};

// Initialize Firebase only once
const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0];
const auth = getAuth(app);

// Analytics is only available in the browser
let analytics;
if (typeof window !== "undefined") {
  analytics = getAnalytics(app);
}

export { app, auth, analytics };
