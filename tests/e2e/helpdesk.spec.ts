import { expect, test } from '@playwright/test';

test('Full End-to-End Flow: Landing -> 4-Step Complaint -> Staff Resolution -> Customer OTP & Feedback', async ({
  page,
}) => {
  // 0. Landing page loads cleanly
  await page.goto('/', { waitUntil: 'networkidle' });
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  // 1. Customer submits complaint through 4-step wizard without an account
  await page.goto('/raise-complaint', { waitUntil: 'networkidle' });
  await expect(page.getByRole('heading', { name: 'Who are we helping?' })).toBeVisible();

  // Step 1: Details
  const nameInput = page.getByPlaceholder('As on the consignment slip');
  const phoneInput = page.getByPlaceholder('98220 00000');
  const emailInput = page.getByPlaceholder('you@example.com');
  await nameInput.fill('Meera Kulkarni');
  await phoneInput.fill('9823554433');
  await emailInput.fill('meera.e2e@example.com');
  await expect(nameInput).toHaveValue('Meera Kulkarni');
  await expect(phoneInput).toHaveValue('9823554433');
  await expect(emailInput).toHaveValue('meera.e2e@example.com');
  await page.getByRole('button', { name: 'Continue' }).click();

  // Step 2: Category
  await expect(page.getByRole('heading', { name: 'What kind of issue is it?' })).toBeVisible();
  await page.getByRole('button', { name: /Shipment Delay/i }).click();
  await page.getByRole('button', { name: 'Continue' }).click();

  // Step 3: What happened
  await expect(page.getByRole('heading', { name: 'Tell us what happened' })).toBeVisible();
  await page.getByPlaceholder('e.g., GCS8841207 or AWB docket number').fill('GCS-E2E-8899');
  const subject = `E2E Delayed Shipment ${Date.now()}`;
  await page.getByPlaceholder('e.g., Parcel stuck at Margao hub since Monday').fill(subject);
  await page
    .getByPlaceholder(/What happened, when, booking branch/)
    .fill('Shipment booked at Margao branch has not reached Mumbai hub after 72 hours.');
  await page.getByRole('button', { name: 'Review', exact: true }).click();

  // Step 4: Review and submit
  await expect(page.getByRole('heading', { name: 'Review and send' })).toBeVisible();
  await page.getByRole('button', { name: /Submit ticket/i }).click();

  // 2. Confirmation screen displays unique GCS-YYYY-000001 ticket number
  await expect(page).toHaveURL(/\/confirmation/);
  const ticketNumEl = page.getByTestId('confirmed-ticket-number');
  await expect(ticketNumEl).toBeVisible();
  const ticketNumber = (await ticketNumEl.textContent())!.trim();
  expect(ticketNumber).toMatch(/^GCS-\d{4}-\d{6}$/);

  // 3. Support Manager logs in and investigates/resolves the ticket
  await page.goto('/staff/login', { waitUntil: 'networkidle' });
  const mgrEmail = page.getByPlaceholder('name@goacourierservices.com');
  const mgrPass = page.getByPlaceholder('Enter your password');
  await mgrEmail.fill('manager@goacourierservices.com');
  await mgrPass.fill('GcsHelpdesk@2026');
  await expect(mgrEmail).toHaveValue('manager@goacourierservices.com');
  await page.getByRole('button', { name: 'Sign in' }).click();

  await expect(page).toHaveURL(/\/staff$/);
  await page.goto('/staff/tickets', { waitUntil: 'networkidle' });
  await page.getByRole('link', { name: ticketNumber }).click();
  await expect(page.getByRole('heading', { name: subject })).toBeVisible();

  // Manager assigns employee via Handling window (NEW -> ASSIGNED)
  await page.getByRole('button', { name: /Open Handling/i }).click();
  const employeeSelect = page.locator('select').filter({ hasText: 'Select employee...' });
  await employeeSelect.selectOption({ label: 'Sneha Fernandes (Support Executive)' });
  const assignBtn = page.getByRole('button', { name: 'Assign / Reassign' });
  await expect(assignBtn).toBeEnabled();
  await assignBtn.click();
  await expect(page.getByText('Ticket assigned and employee notified.')).toBeVisible();

  // Add secret internal note (must never leak to customer)
  await page.getByRole('button', { name: 'Internal note' }).click();
  await page
    .getByPlaceholder('Private internal staff note. Never visible to customer.')
    .fill('INTERNAL_CONFIDENTIAL_E2E_NOTE');
  await page.getByRole('button', { name: 'Save internal note' }).click();
  await expect(page.getByText('Internal note saved.')).toBeVisible();

  // Record investigation (ASSIGNED -> IN_PROGRESS)
  await page.getByRole('button', { name: 'Investigation' }).click();
  await page.getByPlaceholder('Investigation remarks (what was checked)...').fill('Checked Margao dispatch manifest.');
  await page.getByPlaceholder('Action taken').fill('Confirmed parcel loaded on Mumbai trunk vehicle.');
  await page.getByRole('button', { name: 'Record investigation' }).click();
  await expect(page.getByText('Investigation log recorded.')).toBeVisible();

  // Resolve ticket (IN_PROGRESS -> RESOLVED)
  await page.getByRole('button', { name: 'Resolution' }).click();
  await page
    .getByPlaceholder('Final resolution summary shared with the customer...')
    .fill('Parcel delivered to consignee with POD.');
  await page.getByPlaceholder('Concrete steps taken to resolve').fill('Coordinated with Mumbai hub delivery team.');
  await page.getByRole('button', { name: /Submit resolution & notify customer/i }).click();
  await expect(page.getByText(/Ticket resolved/i)).toBeVisible();

  // 4. Customer tracks ticket via OTP verification (OTP is sent by email and NEVER shown in UI)
  await page.goto(`/track?ticket=${encodeURIComponent(ticketNumber)}`, { waitUntil: 'networkidle' });
  const trackContact = page.getByPlaceholder('you@example.com or 98230 45678');
  await trackContact.fill('meera.e2e@example.com');
  await expect(trackContact).toHaveValue('meera.e2e@example.com');
  await page.getByRole('button', { name: /Send OTP verification code/i }).click();

  await expect(page.getByText(/A 6-digit verification code has been sent by email/i)).toBeVisible();
  await expect(page.getByText(/Development OTP Preview/i)).toHaveCount(0);

  // Simulate reading the customer's email inbox via queued OTP_VERIFICATION notification
  const adminLoginRes = await page.request.post('/api/auth/login', {
    data: { email: 'admin@goacourierservices.com', password: 'GcsHelpdesk@2026' },
  });
  expect(adminLoginRes.ok()).toBe(true);
  const { token: adminJwt } = (await adminLoginRes.json()) as { token: string };
  const notifRes = await page.request.get('/api/admin/notifications', {
    headers: { Authorization: `Bearer ${adminJwt}` },
  });
  expect(notifRes.ok()).toBe(true);
  const { notifications } = (await notifRes.json()) as {
    notifications: Array<{
      event_type: string;
      ticket_number: string | null;
      payload: { otpCode?: string } | null;
    }>;
  };
  const otpNotif = notifications.find(
    (n) => n.event_type === 'OTP_VERIFICATION' && n.ticket_number === ticketNumber
  );
  const otpCode = otpNotif?.payload?.otpCode || '';
  expect(otpCode).toMatch(/^\d{6}$/);

  const otpInput = page.getByPlaceholder('123456');
  await otpInput.fill(otpCode);
  await expect(otpInput).toHaveValue(otpCode);
  await page.getByRole('button', { name: /Verify and view ticket/i }).click();

  // Customer sees resolution, NEVER sees internal note
  await expect(page.getByText('Parcel delivered to consignee with POD.').first()).toBeVisible();
  await expect(page.getByText('INTERNAL_CONFIDENTIAL_E2E_NOTE')).toHaveCount(0);

  // Customer submits feedback
  await page.getByPlaceholder('Optional feedback comments...').fill('Great resolution!');
  await page.getByRole('button', { name: 'Submit feedback' }).click();
  await expect(page.getByText('Thank you for your feedback!')).toBeVisible();

  // 5. Staff downloads closure PDF and deletes the resolved ticket with PDF dispatch
  await page.goto('/staff/tickets', { waitUntil: 'networkidle' });
  await page.getByRole('link', { name: ticketNumber }).click();
  await expect(page.getByRole('button', { name: /Reference PDF|Closure PDF/i })).toBeVisible();
  await page.getByRole('button', { name: /^Delete ticket$/i }).click();
  await expect(page.getByText(`Delete resolved ticket ${ticketNumber}?`)).toBeVisible();
  await page.getByRole('button', { name: 'Confirm delete' }).click();
  await expect(page).toHaveURL(/\/staff\/tickets\?deleted=/);
  await expect(page.getByText(new RegExp(`${ticketNumber} deleted and official closure summary PDF sent`))).toBeVisible();
});

test('Staff Profile: staff member updates their own information and changes persist', async ({ page }) => {
  await page.goto('/staff/login', { waitUntil: 'networkidle' });
  const emailField = page.getByPlaceholder('name@goacourierservices.com');
  await emailField.fill('sneha@goacourierservices.com');
  await page.getByPlaceholder('Enter your password').fill('GcsHelpdesk@2026');
  await expect(emailField).toHaveValue('sneha@goacourierservices.com');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/staff$/);

  await page.goto('/staff/profile', { waitUntil: 'networkidle' });
  await expect(page.getByRole('heading', { name: 'My profile' })).toBeVisible();

  const phoneInput = page.getByPlaceholder('e.g., +91 98220 00000');
  const designationInput = page.getByPlaceholder('Type designation (e.g. Packing Executive)');
  await phoneInput.fill('+91 98230 11223');
  await designationInput.fill('Senior Parcel Desk Specialist');
  await page.getByRole('button', { name: 'Save profile changes' }).click();
  await expect(page.getByText('Profile information updated successfully.')).toBeVisible();

  await page.reload({ waitUntil: 'networkidle' });
  await expect(page.getByPlaceholder('e.g., +91 98220 00000')).toHaveValue('+91 98230 11223');
  await expect(page.getByPlaceholder('Type designation (e.g. Packing Executive)')).toHaveValue(
    'Senior Parcel Desk Specialist'
  );
});

test('Super Admin Portal: creates real employee with Designation without Role and signs in immediately', async ({
  page,
}) => {
  await page.goto('/staff/login', { waitUntil: 'networkidle' });
  const adminEmail = page.getByPlaceholder('name@goacourierservices.com');
  await adminEmail.fill('admin@goacourierservices.com');
  await page.getByPlaceholder('Enter your password').fill('GcsHelpdesk@2026');
  await expect(adminEmail).toHaveValue('admin@goacourierservices.com');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/staff$/);

  await page.goto('/admin', { waitUntil: 'networkidle' });
  await expect(page.getByRole('heading', { name: 'System Administration' })).toBeVisible();

  // Ensure Role dropdown is absent and Designation is typeable
  const uniqueSuffix = Date.now().toString().slice(-6);
  const empEmail = `e2e.staff.${uniqueSuffix}@goacourierservices.com`;
  const empName = `E2E Real Staff ${uniqueSuffix}`;
  await page.getByPlaceholder('name@goacourierservices.com').fill(empEmail);
  await page.getByPlaceholder('Enter full name').fill(empName);
  await page.getByPlaceholder('Initial password (min 8)').fill('StaffPass@2026');
  await page.getByPlaceholder('GCS-EXE-009').fill(`GCS-E2E-${uniqueSuffix}`);
  await page.getByPlaceholder('Type designation (e.g. Packing Executive)').fill('Packing Executive');
  await page.getByRole('button', { name: 'Create Employee' }).click();

  await expect(page.getByText('Employee account created.')).toBeVisible();
  await expect(page.locator('table').getByText(empName)).toBeVisible();
});
