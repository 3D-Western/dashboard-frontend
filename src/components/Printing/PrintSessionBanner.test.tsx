import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { PrintSessionBanner } from './PrintSessionBanner';

describe('PrintSessionBanner', () => {
  it('says the member is tapped in and new jobs print right away', () => {
    render(<PrintSessionBanner />);
    expect(screen.getByRole('status')).toHaveTextContent(
      "You're tapped in at the printer. New jobs print right away.",
    );
  });
});
