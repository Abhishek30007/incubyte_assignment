import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ConfirmDialog } from '../ConfirmDialog';

interface Options {
  pending?: boolean;
  error?: string | null;
}

function renderConfirm({ pending = false, error = null }: Options = {}) {
  const onConfirm = vi.fn();
  const onCancel = vi.fn();
  render(
    <ConfirmDialog
      title="Cancel booking?"
      message="Your 2 tickets for Rock Night will be released."
      confirmLabel="Cancel booking"
      pendingLabel="Cancelling…"
      cancelLabel="Keep booking"
      pending={pending}
      error={error}
      onConfirm={onConfirm}
      onCancel={onCancel}
    />,
  );
  return { onConfirm, onCancel };
}

const dialog = () => screen.getByRole('alertdialog', { name: 'Cancel booking?' });
const button = (name: string) => within(dialog()).getByRole('button', { name });

describe('ConfirmDialog (FE-6, FE-9)', () => {
  it('is a modal alert dialog described by its message, focusing the safe choice', () => {
    renderConfirm();

    expect(dialog()).toHaveAttribute('aria-modal', 'true');
    expect(dialog()).toHaveAccessibleDescription('Your 2 tickets for Rock Night will be released.');
    expect(button('Keep booking')).toHaveFocus();
  });

  it('reports confirm and cancel choices', async () => {
    const { onConfirm, onCancel } = renderConfirm();

    await userEvent.click(button('Cancel booking'));
    expect(onConfirm).toHaveBeenCalledOnce();

    await userEvent.click(button('Keep booking'));
    expect(onCancel).toHaveBeenCalledOnce();
  });

  it('cancels on Escape', async () => {
    const { onCancel } = renderConfirm();

    await userEvent.keyboard('{Escape}');

    expect(onCancel).toHaveBeenCalledOnce();
  });

  it('disables confirming while pending', () => {
    renderConfirm({ pending: true });

    expect(button('Cancelling…')).toBeDisabled();
  });

  it('shows an error in an alert', () => {
    renderConfirm({ error: 'This event has already started' });

    expect(within(dialog()).getByRole('alert')).toHaveTextContent('This event has already started');
  });
});
