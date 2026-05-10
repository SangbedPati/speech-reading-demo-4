import LoginForm from '@/components/LoginForm';

export const metadata = {
  title: 'Login - SpeedRead',
};

export default function LoginPage() {
  return (
    <div className="min-h-screen flex flex-col justify-center bg-[#0b0f0d]">
      <LoginForm />
    </div>
  );
}
