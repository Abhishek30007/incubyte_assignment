import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Toast } from '../Toast';

const region = () => screen.getByRole('status', { name: 'Notifications' });

describe('Toast (FE-5, FE-9)', () => {
  afterEach(() => vi.useRealTimers());

  it('keeps an empty polite live region when there is no message', () => {
    render(<Toast message={null} onDismiss={vi.fn()} />);

    expect(region()).toHaveAttribute('aria-live', 'polite');
    expect(region()).toBeEmptyDOMElement();
  });

  it('shows the message with a Dismiss button', async () => {
    const onDismiss = vi.fn();
    render(<Toast message="Booked 2 tickets for Rock Night." onDismiss={onDismiss} />);

    expect(region()).toHaveTextContent('Booked 2 tickets for Rock Night.');
    await userEvent.click(within(region()).getByRole('button', { name: 'Dismiss notification' }));

    expect(onDismiss).toHaveBeenCalledOnce();
  });

  it('dismisses itself after 5 seconds', () => {
    vi.useFakeTimers();
    const onDismiss = vi.fn();
    render(<Toast message="Booked 1 ticket for Rock Night." onDismiss={onDismiss} />);

    act(() => vi.advanceTimersByTime(4999));
    expect(onDismiss).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(onDismiss).toHaveBeenCalledOnce();
  });
});
