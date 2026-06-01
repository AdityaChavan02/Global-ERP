# Mail Service Documentation

## Overview

The mail service provides email functionality for the Global-ERP application using SMTP with Gmail. Emails are sent from `ramsingh69929@gmail.com`.

## Setup Instructions

### 1. Environment Configuration

Create a `.env` file in the `rag_backend` directory with the following configuration:

```
MAIL_USER=ramsingh69929@gmail.com
MAIL_PASSWORD=your-app-password-here
MAIL_FROM=ramsingh69929@gmail.com
```

### 2. Gmail App Password Setup

Since Gmail requires additional security, you need to generate an **App Password**:

1. Go to [Google Account Security](https://myaccount.google.com/security)
2. Enable **2-Step Verification** if not already enabled
3. Go to [App Passwords](https://myaccount.google.com/apppasswords)
4. Select "Mail" and "Windows Computer" (or your device)
5. Google will generate a 16-character password
6. Copy this password and paste it in your `.env` file as `MAIL_PASSWORD`

### 3. Install Dependencies

```bash
npm install
```

The `nodemailer` package is already in your dependencies.

## Available Mail Endpoints

### 1. Send General Email
**POST** `/api/mail/send`

Send a custom email with full control over content.

**Request Body:**
```json
{
  "to": "recipient@example.com",
  "subject": "Email Subject",
  "html": "<p>HTML email content</p>",
  "text": "Plain text version (optional)",
  "cc": "cc@example.com",
  "bcc": "bcc@example.com"
}
```

**Response:**
```json
{
  "success": true,
  "message": "Email sent successfully"
}
```

---

### 2. Send Welcome Email
**POST** `/api/mail/welcome`

Send a welcome email to a new user.

**Request Body:**
```json
{
  "name": "John Doe",
  "email": "john@example.com"
}
```

---

### 3. Send Password Reset Email
**POST** `/api/mail/password-reset`

Send a password reset link to the user.

**Request Body:**
```json
{
  "email": "user@example.com",
  "resetLink": "https://yourapp.com/reset?token=xxx",
  "name": "John Doe"
}
```

---

### 4. Send Offer Letter Email
**POST** `/api/mail/offer-letter`

Send an offer letter email to a candidate.

**Request Body:**
```json
{
  "email": "candidate@example.com",
  "candidateName": "Jane Smith",
  "positionTitle": "Senior Developer"
}
```

---

### 5. Send Employee Onboarding Email
**POST** `/api/mail/onboarding`

Send an onboarding email to a new employee.

**Request Body:**
```json
{
  "email": "employee@example.com",
  "employeeName": "John Doe",
  "designation": "Software Engineer"
}
```

---

### 6. Send Vendor Registration Link (Procurement)
**POST** `/api/mail/procurement/vendor-registration-link`

Send a vendor registration form link to a supplier contact.

**Request Body:**
```json
{
  "vendorEmail": "vendor@example.com",
  "vendorCompany": "Vendor Co",
  "deadline": "2026-06-30",
  "link": "https://yourapp.com/vendor-registration?token=..."
}
```

---

## Usage Examples

### Using cURL

```bash
# Send welcome email
curl -X POST http://localhost:5000/api/mail/welcome \
  -H "Content-Type: application/json" \
  -d '{
    "name": "John Doe",
    "email": "john@example.com"
  }'

# Send password reset email
curl -X POST http://localhost:5000/api/mail/password-reset \
  -H "Content-Type: application/json" \
  -d '{
    "email": "user@example.com",
    "resetLink": "https://yourapp.com/reset?token=abc123",
    "name": "John Doe"
  }'
```

### Using JavaScript/TypeScript

```typescript
// Import mail service functions
import { sendWelcomeEmail, sendPasswordResetEmail } from './services/mailService';

// Send welcome email
const result = await sendWelcomeEmail('John Doe', 'john@example.com');
if (result) {
  console.log('Welcome email sent');
}

// Send password reset email
const resetResult = await sendPasswordResetEmail(
  'user@example.com',
  'https://yourapp.com/reset?token=abc123',
  'John Doe'
);
```

---

## Integrating with Existing Routes

### Example: Send Welcome Email After User Registration

```typescript
// In your authController.ts
import { sendWelcomeEmail } from '../services/mailService';

export const registerUser = async (req: Request, res: Response) => {
  try {
    // ... your registration logic ...
    
    const { name, email } = req.body;
    
    // Send welcome email
    await sendWelcomeEmail(name, email);
    
    // ... rest of your logic ...
  } catch (error) {
    // ... error handling ...
  }
};
```

### Example: Send Password Reset Email

```typescript
// In your authController.ts
import { sendPasswordResetEmail } from '../services/mailService';

export const forgotPassword = async (req: Request, res: Response) => {
  try {
    const { email } = req.body;
    
    // ... generate reset token ...
    const resetLink = `https://yourapp.com/reset-password?token=${resetToken}`;
    
    // Send password reset email
    const user = await getUser(email);
    await sendPasswordResetEmail(email, resetLink, user.name);
    
    return res.json({
      success: true,
      message: 'Password reset link sent to your email'
    });
  } catch (error) {
    // ... error handling ...
  }
};
```

---

## Email Templates

The service includes pre-built templates for:

1. **Welcome Email** - Sent when a new account is created
2. **Password Reset Email** - Sent for password recovery
3. **Offer Letter Email** - Sent to job candidates
4. **Employee Onboarding Email** - Sent to new employees
5. **Notification Email** - Generic template for custom notifications

All templates are professional, HTML-formatted, and responsive.

---

## Troubleshooting

### "Invalid credentials" Error
- Ensure you're using an **App Password**, not your regular Gmail password
- Verify the password is copied correctly (16 characters, no spaces)

### "Service unavailable" Error
- Check your internet connection
- Verify Gmail SMTP is accessible from your location/network
- Try temporarily disabling any firewall or VPN

### Email Not Received
- Check spam/junk folder
- Verify the recipient email is correct
- Check mail service logs for errors: `console.log` output in terminal

### Configuration Not Loading
- Ensure `.env` file is in the `rag_backend` directory
- Restart the development server after updating `.env`
- Verify `dotenv` is imported in `mailService.ts`

---

## Security Best Practices

1. **Never commit `.env` file** - Use `.env.example` as template
2. **Use App Passwords** - Don't use your main Gmail password
3. **Validate email addresses** - Implement email validation before sending
4. **Rate limiting** - Consider implementing rate limiting on mail endpoints
5. **Audit logs** - Log all sent emails for compliance
6. **Error handling** - Don't expose sensitive information in error messages

---

## Performance Tips

- **Queue emails** - For high volume, consider using a job queue (Bull, Bee-Queue)
- **Batch sending** - Group similar emails for better throughput
- **Retry logic** - Implement retry mechanism for failed sends
- **Template caching** - Cache compiled email templates

---

## Support

For issues or questions, refer to:
- [Nodemailer Documentation](https://nodemailer.com/)
- [Gmail SMTP Guide](https://support.google.com/accounts/answer/185833)
