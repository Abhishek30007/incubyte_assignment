import { render, screen } from '@testing-library/react';
import App from '../App';

describe('App shell', () => {
  it('renders the brand in a banner and a main content region', () => {
    render(<App />);

    const banner = screen.getByRole('banner');
    expect(banner).toHaveTextContent('Event Ticket Booking');
    expect(screen.getByRole('main')).toBeInTheDocument();
  });
});
