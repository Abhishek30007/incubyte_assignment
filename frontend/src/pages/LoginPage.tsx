import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router';
import { useAuth } from '../auth/AuthContext';
import { AuthCard } from '../components/AuthCard';
import { FormField } from '../components/FormField';
import { SubmitButton } from '../components/SubmitButton';
import { messageFor } from '../lib/errors';
import { emailError, hasErrors, requiredError, type FieldErrors } from '../lib/validation';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

export function LoginPage() {
  useDocumentTitle('Log in');
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<FieldErrors<'email' | 'password'>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  if (user && !pending) return <Navigate to="/" replace />;

  const handleSubmit = async () => {
    const found = { email: emailError(email), password: requiredError(password, 'Password') };
    setErrors(found);
    setServerError(null);
    if (hasErrors(found)) return;
    setPending(true);
    try {
      await login(email.trim(), password);
      navigate('/');
    } catch (error) {
      setServerError(messageFor(error));
      setPending(false);
    }
  };

  return (
    <AuthCard
      title="Log in"
      onSubmit={() => void handleSubmit()}
      serverError={serverError}
      footer={
        <>
          New here?{' '}
          <Link to="/register" className="font-medium text-indigo-600 hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      <FormField
        label="Email"
        type="email"
        autoComplete="email"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        error={errors.email}
      />
      <FormField
        label="Password"
        type="password"
        autoComplete="current-password"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        error={errors.password}
      />
      <SubmitButton pending={pending} label="Log in" pendingLabel="Logging in…" />
    </AuthCard>
  );
}
