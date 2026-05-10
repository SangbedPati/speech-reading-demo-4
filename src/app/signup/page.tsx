import SignupForm from '@/components/SignupForm';

export const metadata = {
  title: 'Sign Up - SpeedRead',
};

export default function SignupPage() {
  return (
    <div className="min-h-screen flex flex-col justify-center bg-[#0b0f0d]">
      <SignupForm />
    </div>
  );
}
