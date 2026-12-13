import { useState, type ChangeEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { useAuth } from '../auth/AuthContext';
import { AuthCard } from '../components/AuthCard';
import { FormField } from '../components/FormField';
import { SubmitButton } from '../components/SubmitButton';
import { messageFor } from '../lib/errors';
import {
  emailError,
  hasErrors,
  nameError,
  newPasswordError,
  type FieldErrors,
} from '../lib/validation';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

type Field = 'name' | 'email' | 'password' | 'confirm';

export function RegisterPage() {
  useDocumentTitle('Create an account');
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState<Record<Field, string>>({
    name: '',
    email: '',
    password: '',
    confirm: '',
  });
  const [errors, setErrors] = useState<FieldErrors<Field>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const update = (field: Field) => (event: ChangeEvent<HTMLInputElement>) =>
    setForm((current) => ({ ...current, [field]: event.target.value }));

  const handleSubmit = async () => {
    const found: FieldErrors<Field> = {
      name: nameError(form.name),
      email: emailError(form.email),
      password: newPasswordError(form.password),
      confirm: form.confirm === form.password ? undefined : 'Passwords do not match',
    };
    setErrors(found);
    setServerError(null);
    if (hasErrors(found)) return;
    setPending(true);
    try {
      await register(form.name.trim(), form.email.trim(), form.password);
      navigate('/');
    } catch (error) {
      setServerError(messageFor(error));
      setPending(false);
    }
  };

  return (
    <AuthCard
      title="Create an account"
      onSubmit={() => void handleSubmit()}
      serverError={serverError}
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="font-medium text-indigo-600 hover:underline">
            Log in
          </Link>
        </>
      }
    >
      <FormField
        label="Name"
        autoComplete="name"
        value={form.name}
        onChange={update('name')}
        error={errors.name}
      />
      <FormField
        label="Email"
        type="email"
        autoComplete="email"
        value={form.email}
        onChange={update('email')}
        error={errors.email}
      />
      <FormField
        label="Password"
        type="password"
        autoComplete="new-password"
        value={form.password}
        onChange={update('password')}
        error={errors.password}
      />
      <FormField
        label="Confirm password"
        type="password"
        autoComplete="new-password"
        value={form.confirm}
        onChange={update('confirm')}
        error={errors.confirm}
      />
      <SubmitButton pending={pending} label="Create account" pendingLabel="Creating account…" />
    </AuthCard>
  );
}
