-- GCS Helpdesk Version 1.0 — Seed Data (SRS Sections 2, 4.4, 5, 7, 9, 15, 16, 18)

-- Roles
INSERT INTO roles (code, name, description) VALUES
  ('CUSTOMER', 'Customer', 'External customer submitting and tracking complaints via OTP'),
  ('SUPPORT_EXECUTIVE', 'Support Executive', 'Investigates tickets, adds internal notes, communicates with customers, resolves tickets'),
  ('BRANCH_MANAGER', 'Branch Manager', 'Views branch tickets, allocates branch work, monitors pending cases, escalates'),
  ('SUPPORT_MANAGER', 'Support Manager', 'Views all complaints, assigns/reassigns, changes priority, monitors SLAs, exports reports'),
  ('SUPER_ADMIN', 'Super Administrator', 'Full system administration: users, roles, branches, categories, SLAs, templates, audit logs')
ON CONFLICT (code) DO NOTHING;

-- Permissions
INSERT INTO permissions (code, description) VALUES
  ('ticket:view_all', 'View all tickets across all branches'),
  ('ticket:view_branch', 'View tickets belonging to own branch'),
  ('ticket:view_assigned', 'View tickets assigned to self'),
  ('ticket:assign', 'Assign or reassign tickets to employees'),
  ('ticket:priority_update', 'Update ticket priority'),
  ('ticket:status_update', 'Update permitted ticket statuses'),
  ('ticket:escalate', 'Escalate unresolved complaints'),
  ('ticket:resolve', 'Submit ticket resolution'),
  ('ticket:close', 'Formally close resolved tickets'),
  ('ticket:reopen_closed', 'Reopen closed tickets with recorded reason'),
  ('investigation:add', 'Add investigation and follow-up logs'),
  ('partner_followup:add', 'Manage courier partner follow-ups'),
  ('internal_note:add', 'Add private internal staff notes'),
  ('public_comment:add', 'Send public comments to customers'),
  ('report:view', 'View management dashboards and reports'),
  ('report:export', 'Export reports to CSV, Excel, and PDF'),
  ('admin:users', 'Create, edit, deactivate, and reactivate employee accounts'),
  ('admin:config', 'Configure branches, departments, categories, SLAs, holidays, and settings'),
  ('admin:audit_logs', 'View security and activity audit logs'),
  ('admin:notifications', 'Inspect email queue and retry failed notifications')
ON CONFLICT (code) DO NOTHING;

-- Role-Permission mapping
WITH rp AS (
  SELECT r.id AS role_id, p.id AS permission_id
  FROM roles r
  JOIN permissions p ON (
    (r.code = 'SUPPORT_EXECUTIVE' AND p.code IN (
      'ticket:view_assigned','ticket:view_branch','ticket:status_update','ticket:resolve',
      'investigation:add','partner_followup:add','internal_note:add','public_comment:add'
    )) OR
    (r.code = 'BRANCH_MANAGER' AND p.code IN (
      'ticket:view_branch','ticket:view_assigned','ticket:assign','ticket:status_update','ticket:escalate',
      'ticket:resolve','ticket:close','ticket:reopen_closed','investigation:add','partner_followup:add',
      'internal_note:add','public_comment:add','report:view','report:export'
    )) OR
    (r.code = 'SUPPORT_MANAGER' AND p.code IN (
      'ticket:view_all','ticket:assign','ticket:priority_update','ticket:status_update','ticket:escalate',
      'ticket:resolve','ticket:close','ticket:reopen_closed','investigation:add','partner_followup:add',
      'internal_note:add','public_comment:add','report:view','report:export'
    )) OR
    (r.code = 'SUPER_ADMIN')
  )
)
INSERT INTO role_permissions (role_id, permission_id)
SELECT role_id, permission_id FROM rp
ON CONFLICT DO NOTHING;

-- Initial Branches (SRS Section 16)
INSERT INTO branches (code, name, city, state) VALUES
  ('GOA-MRG', 'Margao', 'Margao', 'Goa'),
  ('GOA-AGS', 'Agassaim', 'Agassaim', 'Goa'),
  ('GOA-PRV', 'Porvorim', 'Porvorim', 'Goa'),
  ('GOA-MPS', 'Mapusa', 'Mapusa', 'Goa'),
  ('GOA-MRC', 'Marcel', 'Marcel', 'Goa'),
  ('GOA-NVL', 'Navelim', 'Navelim', 'Goa'),
  ('GOA-CNC', 'Canacona', 'Canacona', 'Goa'),
  ('GOA-BNL', 'Benaulim', 'Benaulim', 'Goa'),
  ('GOA-SNV', 'Sanvordem', 'Sanvordem', 'Goa'),
  ('MH-MUM', 'Mumbai', 'Mumbai', 'Maharashtra'),
  ('MH-AUR', 'Aurangabad', 'Chhatrapati Sambhajinagar', 'Maharashtra')
ON CONFLICT (name) DO NOTHING;

-- Initial Departments (SRS Section 7)
INSERT INTO departments (code, name, description) VALUES
  ('CUST_SUP', 'Customer Support', 'Frontline customer complaint handling and communication'),
  ('DOM_COUR', 'Domestic Courier', 'Domestic parcel operations and linehaul'),
  ('INTL_COUR', 'International Courier', 'International shipments and customs coordination'),
  ('AIRPORT_LF', 'Airport Lost & Found', 'Airport baggage and lost & found delivery services'),
  ('PICKUP_DEL', 'Pickup & Delivery', 'First-mile pickup and last-mile delivery operations'),
  ('FREIGHT', 'Freight Division', 'Bulk cargo and freight shipments'),
  ('ACCOUNTS', 'Accounts & Billing', 'Invoicing, charges, payment and approved refund processing'),
  ('MGMT', 'Management', 'Escalations, SLA governance and executive oversight')
ON CONFLICT (name) DO NOTHING;

-- Initial 12 Complaint Categories & Subcategories (SRS Section 4.4)
INSERT INTO categories (name, sort_order) VALUES
  ('Shipment Delay', 1),
  ('Shipment Tracking', 2),
  ('Damaged Shipment', 3),
  ('Missing Shipment', 4),
  ('Missing Items', 5),
  ('Delivery Issue', 6),
  ('Pickup Issue', 7),
  ('Staff Behaviour', 8),
  ('Billing & Payment', 9),
  ('Airport Lost & Found', 10),
  ('International Customs', 11),
  ('Other', 12)
ON CONFLICT (name) DO NOTHING;

WITH sub_data(cat_name, sub_name, ord) AS (
  VALUES
    ('Shipment Delay', 'Domestic', 1),
    ('Shipment Delay', 'International', 2),
    ('Shipment Tracking', 'No update', 1),
    ('Shipment Tracking', 'Incorrect update', 2),
    ('Damaged Shipment', 'Packaging damage', 1),
    ('Damaged Shipment', 'Contents damage', 2),
    ('Missing Shipment', 'Shipment not traceable', 1),
    ('Missing Items', 'Partial items missing', 1),
    ('Missing Items', 'Entire contents missing', 2),
    ('Delivery Issue', 'Not delivered', 1),
    ('Delivery Issue', 'Wrong delivery', 2),
    ('Delivery Issue', 'POD issue', 3),
    ('Pickup Issue', 'Pickup delayed', 1),
    ('Pickup Issue', 'Pickup not arranged', 2),
    ('Staff Behaviour', 'Branch staff', 1),
    ('Staff Behaviour', 'Pickup staff', 2),
    ('Staff Behaviour', 'Delivery staff', 3),
    ('Billing & Payment', 'Incorrect charges', 1),
    ('Billing & Payment', 'Payment issue', 2),
    ('Airport Lost & Found', 'Collection', 1),
    ('Airport Lost & Found', 'Authorization', 2),
    ('Airport Lost & Found', 'Delivery', 3),
    ('International Customs', 'Customs hold', 1),
    ('International Customs', 'Documentation', 2),
    ('International Customs', 'Duties', 3),
    ('Other', 'General complaint', 1)
)
INSERT INTO subcategories (category_id, name, sort_order)
SELECT c.id, s.sub_name, s.ord
FROM sub_data s
JOIN categories c ON c.name = s.cat_name
ON CONFLICT (category_id, name) DO NOTHING;

-- Courier Partner Directory (SRS Section 9)
INSERT INTO courier_partners (name) VALUES
  ('India Post'),
  ('Blue Dart'),
  ('DHL'),
  ('FedEx'),
  ('Other')
ON CONFLICT (name) DO NOTHING;

-- SLA Policies (SRS Section 15: 1 working day = 510 minutes [9:30 AM - 6:00 PM])
INSERT INTO sla_policies (priority, first_response_minutes, investigation_review_minutes, reminder_before_minutes, auto_escalate_after_breach_minutes) VALUES
  ('URGENT', 60, 240, 20, 60),
  ('HIGH', 120, 510, 30, 120),
  ('NORMAL', 240, 1020, 60, 240),
  ('LOW', 510, 1530, 120, 480)
ON CONFLICT (priority) DO NOTHING;

-- Default Public Holidays (Goa / India sample calendar, editable in Admin)
INSERT INTO holidays (holiday_date, name) VALUES
  ('2026-01-26', 'Republic Day'),
  ('2026-08-15', 'Independence Day'),
  ('2026-10-02', 'Gandhi Jayanti'),
  ('2026-12-19', 'Goa Liberation Day'),
  ('2026-12-25', 'Christmas Day')
ON CONFLICT (holiday_date) DO NOTHING;

-- System Settings (SRS Section 18)
INSERT INTO system_settings (key, value, description) VALUES
  ('branding', '{"companyName":"Goa Courier Services™","applicationName":"GCS Helpdesk","tagline":"Every Issue Matters. Every Ticket Tracked.","supportEmail":"support@goacourierservices.com","managementEmail":"management@goacourierservices.com","supportPhone":"+91 832 270 0000"}'::jsonb, 'Company name, branding, and support contacts'),
  ('business_hours', '{"timezone":"Asia/Kolkata","startTime":"09:30","endTime":"18:00","workingDays":[1,2,3,4,5,6]}'::jsonb, 'Business hours (Monday-Saturday 9:30 AM-6:00 PM IST, Sunday holiday)'),
  ('attachments', '{"maxFiles":5,"maxSizeBytes":5242880,"allowedMimeTypes":["image/jpeg","image/png","application/pdf"]}'::jsonb, 'Upload size and file-type constraints'),
  ('ticket_policy', '{"prefix":"GCS","autoCloseDays":7,"reopenWindowDays":14,"requireCustomerOtp":true}'::jsonb, 'Ticket numbering, reopening, and automatic closure rules')
ON CONFLICT (key) DO NOTHING;

-- Email Templates (SRS Sections 5.2, 5.3, 5.4, 18)
INSERT INTO email_templates (key, name, subject_template, body_template) VALUES
  ('CUSTOMER_ACK', 'Customer Acknowledgement', 'Your Complaint Has Been Registered – {{ticketNumber}}',
   E'Dear {{customerName}},\n\nThank you for contacting Goa Courier Services™. Your complaint has been registered.\n\nTicket Number: {{ticketNumber}}\nRegistered On: {{createdAtIST}}\nCategory: {{categoryName}}\nSubject: {{subject}}\nTracking Reference: {{trackingNumber}}\n\nYou can track the status of your complaint anytime at: {{trackUrl}}\nFor assistance, contact {{supportEmail}} or {{supportPhone}}.\n\nRegards,\nGCS Helpdesk'),
  ('INTERNAL_NEW_TICKET', 'Internal New Ticket Alert', 'New Complaint Registered – {{ticketNumber}}',
   E'A new customer complaint has been registered.\n\nTicket Number: {{ticketNumber}}\nCustomer: {{customerName}}\nPhone: {{customerPhone}}\nEmail: {{customerEmail}}\nTracking Number: {{trackingNumber}}\nCategory: {{categoryName}}\nSubject: {{subject}}\nRegistered On: {{createdAtIST}}\n\nDescription:\n{{description}}\n\nView Ticket: {{staffUrl}}'),
  ('TICKET_ASSIGNED', 'Ticket Assigned to Employee', 'Ticket Assigned – {{ticketNumber}}',
   E'Hello {{assigneeName}},\n\nTicket {{ticketNumber}} has been assigned to you.\nSubject: {{subject}}\nPriority: {{priority}}\nRemarks: {{remarks}}\n\nOpen Ticket: {{staffUrl}}'),
  ('INFO_REQUESTED', 'Information Requested from Customer', 'Information Requested – {{ticketNumber}}',
   E'Dear {{customerName}},\n\nOur support team needs additional details regarding your complaint {{ticketNumber}}:\n\n{{message}}\n\nPlease reply securely via the tracking portal: {{trackUrl}}'),
  ('CUSTOMER_RESPONDED', 'Customer Responded', 'Customer Update Received – {{ticketNumber}}',
   E'Customer {{customerName}} posted an update on ticket {{ticketNumber}}:\n\n{{message}}\n\nOpen Ticket: {{staffUrl}}'),
  ('TICKET_ESCALATED', 'Ticket Escalated', 'Ticket Escalated – {{ticketNumber}}',
   E'Ticket {{ticketNumber}} has been escalated.\nPriority: {{priority}}\nReason: {{reason}}\n\nOpen Ticket: {{staffUrl}}'),
  ('TICKET_RESOLVED', 'Ticket Resolved', 'Your Complaint Has Been Resolved – {{ticketNumber}}',
   E'Dear {{customerName}},\n\nYour complaint {{ticketNumber}} has been marked as RESOLVED.\nResolution Category: {{resolutionCategory}}\nSummary: {{resolutionSummary}}\nAction Taken: {{resolutionAction}}\n\nPlease review the resolution and share your feedback at: {{trackUrl}}'),
  ('TICKET_CLOSED', 'Ticket Closed', 'Your Complaint Has Been Closed – {{ticketNumber}}',
   E'Dear {{customerName}},\n\nYour complaint {{ticketNumber}} is now formally CLOSED.\nThank you for helping us serve you better.\n\nView Summary: {{trackUrl}}'),
  ('TICKET_REOPENED', 'Ticket Reopened', 'Ticket Reopened – {{ticketNumber}}',
   E'Ticket {{ticketNumber}} has been reopened.\nReason: {{reason}}\n\nOpen Ticket: {{staffUrl}}'),
  ('SLA_OVERDUE', 'SLA Overdue Alert', 'SLA Overdue Alert – {{ticketNumber}}',
   E'Ticket {{ticketNumber}} has exceeded its SLA target ({{dueAtIST}}).\nPriority: {{priority}}\nStatus: {{status}}\n\nImmediate attention required: {{staffUrl}}'),
  ('OTP_VERIFICATION', 'Customer Tracking OTP', 'GCS Helpdesk Verification Code – {{ticketNumber}}',
   E'Dear {{customerName}},\n\nYour one-time verification code to view complaint {{ticketNumber}} is: {{otpCode}}\n\nThis code expires in 10 minutes. Never share this code with anyone.')
ON CONFLICT (key) DO NOTHING;
