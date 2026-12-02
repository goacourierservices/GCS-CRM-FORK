import { expect, test } from '@playwright/test';

test('Full SRS Section 26.3 End-to-End Flow: Complaint -> Staff Investigation & Resolution -> Customer OTP Tracking & Feedback', async ({
  page,
}) => {
  // 1. Customer submits complaint without an account
  await page.goto('/raise-complaint');
  await expect(page.getByRole('heading', { name: 'Raise a Complaint' })).toBeVisible();

  await page.getByPlaceholder('Full name').fill('Meera Kulkarni');
  await page.getByPlaceholder('you@example.com').fill('meera.e2e@example.com');
  await page.getByPlaceholder('9823000000').fill('9823554433');
  await page.getByPlaceholder('e.g., GCS-123456 or AWB number').fill('GCS-E2E-8899');
  const subject = `E2E Delayed Shipment ${Date.now()}`;
  await page.getByPlaceholder('Brief summary of the issue').fill(subject);
  await page
    .getByPlaceholder(/Describe what happened/)
    .fill('Shipment booked at Margao branch has not reached Mumbai hub after 72 hours.');

  await page.getByRole('button', { name: /Submit Complaint/i }).click();

  // 2. Confirmation screen displays unique GCS-YYYY-000001 ticket number
  await expect(page).toHaveURL(/\/confirmation/);
  const ticketNumEl = page.getByTestId('confirmed-ticket-number');
  await expect(ticketNumEl).toBeVisible();
  const ticketNumber = (await ticketNumEl.textContent())!.trim();
  expect(ticketNumber).toMatch(/^GCS-\d{4}-\d{6}$/);

  // 3. Support Manager logs in and investigates/resolves the ticket
  await page.goto('/staff/login');
  await page.getByPlaceholder('name@goacourierservices.com').fill('manager@goacourierservices.com');
  await page.getByPlaceholder('••••••••').fill('GcsHelpdesk@2026');
  await page.getByRole('button', { name: 'Sign In' }).click();

  await expect(page).toHaveURL(/\/staff$/);
  await page.goto('/staff/tickets');
  await page.getByRole('link', { name: ticketNumber }).click();

  // Manager assigns employee (NEW -> ASSIGNED)
  const employeeSelect = page.locator('select').filter({ hasText: 'Select employee...' });
  await employeeSelect.selectOption({ label: 'Sneha Fernandes (Support Executive)' });
  await page.getByRole('button', { name: 'Assign / Reassign Ticket' }).click();
  await expect(page.getByText('Ticket assigned and employee notified.')).toBeVisible();

  // Add secret internal note (must never leak to customer)
  await page.getByPlaceholder('Private staff investigation note...').fill('INTERNAL_CONFIDENTIAL_E2E_NOTE');
  await page.getByRole('button', { name: 'Add Internal Note' }).click();
  await expect(page.getByText('Internal note saved.')).toBeVisible();

  // Record investigation (ASSIGNED -> IN_PROGRESS)
  await page.getByRole('button', { name: /Investigation & Follow-up/i }).click();
  await page.getByPlaceholder('Investigation remarks (what was checked)...').fill('Checked Margao dispatch manifest.');
  await page.getByPlaceholder('Action taken').fill('Confirmed parcel loaded on Mumbai trunk vehicle.');
  await page.getByRole('button', { name: 'Record Investigation' }).click();
  await expect(page.getByText('Investigation log recorded.')).toBeVisible();

  // Resolve ticket (IN_PROGRESS -> RESOLVED)
  await page.getByRole('button', { name: /Resolution & Feedback/i }).click();
  await page.getByPlaceholder('Final resolution summary shared with the customer...').fill('Parcel delivered to consignee with POD.');
  await page.getByPlaceholder('Concrete steps taken to resolve').fill('Coordinated with Mumbai hub delivery team.');
  await page.getByRole('button', { name: /Submit Resolution/i }).click();
  await expect(page.getByText(/Ticket resolved/i)).toBeVisible();

  // 4. Customer tracks ticket via OTP verification
  await page.goto(`/track?ticket=${encodeURIComponent(ticketNumber)}`);
  await page.getByPlaceholder('you@example.com or 9823000000').fill('meera.e2e@example.com');
  await page.getByRole('button', { name: /Send OTP/i }).click();

  const devOtpText = await page.locator('text=Development OTP Preview:').locator('..').textContent();
  const otpMatch = devOtpText?.match(/(\d{6})/);
  expect(otpMatch).toBeTruthy();

  await page.getByPlaceholder('123456').fill(otpMatch![1]);
  await page.getByRole('button', { name: /Verify & View Ticket/i }).click();

  // Customer sees resolution, NEVER sees internal note
  await expect(page.getByText('Parcel delivered to consignee with POD.').first()).toBeVisible();
  await expect(page.getByText('INTERNAL_CONFIDENTIAL_E2E_NOTE')).toHaveCount(0);

  // Customer submits feedback
  await page.getByPlaceholder('Optional feedback comments...').fill('Great resolution!');
  await page.getByRole('button', { name: 'Submit Feedback' }).click();
  await expect(page.getByText('Thank you for your feedback!')).toBeVisible();
});
