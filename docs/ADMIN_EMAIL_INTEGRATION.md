# Admin Department Email Integration Guide

## Overview

The Admin Dashboard now includes a complete email integration system that allows administrators to automatically send candidate onboarding links to candidates' email addresses using Gmail SMTP.

## How It Works

### 1. **Generate Candidate Links**

In the Admin Dashboard, under the **"Candidate Onboarding Link Generator"** section:

1. Enter the candidate's **Full Name**
2. Enter the candidate's **Email Address**
3. Select the candidate's **Department** from the dropdown
4. Click **"Generate Package"** button

This generates secure links for all onboarding forms:
- Candidate Portal
- Employee Onboarding Form
- ESI Form (Employee State Insurance)
- EPF Form (Employee Provident Fund)
- Nomination and Declaration Form

### 2. **Send Email to Candidate**

After generating the links, a green **"Send Email"** button appears:

1. Click **"Send Email"** button
2. The system will automatically send a professionally formatted HTML email to the candidate
3. The email includes:
   - Personalized greeting with candidate name
   - Department information
   - All 5 form links with color-coded buttons
   - Clear instructions
   - Professional formatting

### 3. **Email Features**

The email sent to candidates includes:
- ✅ Professional HTML template
- ✅ Color-coded buttons for each form
- ✅ Clear instructions and descriptions
- ✅ Responsive design (works on mobile & desktop)
- ✅ Important reminders and warnings
- ✅ HR contact information
- ✅ Sent from: ramsingh69929@gmail.com

## Backend API Endpoint

**Endpoint:** `POST /api/mail/admin/send-candidate-links`

**Request Body:**
```json
{
  "email": "candidate@example.com",
  "candidateName": "John Doe",
  "department": "Engineering",
  "links": {
    "portal": "https://yourapp.com/candidate-portal?candidateId=cand_12345",
    "onboarding": "https://yourapp.com/candidate-portal?candidateId=cand_12345",
    "esi": "https://yourapp.com/esi-form?candidateId=cand_12345",
    "epf": "https://yourapp.com/epf-form?candidateId=cand_12345",
    "nomination": "https://yourapp.com/nomination-form?candidateId=cand_12345"
  }
}
```

**Success Response:**
```json
{
  "success": true,
  "message": "Candidate links email sent successfully to candidate@example.com"
}
```

**Error Response:**
```json
{
  "success": false,
  "message": "Error message describing what went wrong"
}
```

## Setup Requirements

### 1. Environment Configuration

Make sure your `.env` file in `rag_backend` contains:

```env
MAIL_USER=ramsingh69929@gmail.com
MAIL_PASSWORD=your-app-password-here
MAIL_FROM=ramsingh69929@gmail.com
```

### 2. Gmail App Password

1. Go to [Google Account Security](https://myaccount.google.com/security)
2. Enable **2-Step Verification** (if not already enabled)
3. Go to [App Passwords](https://myaccount.google.com/apppasswords)
4. Select "Mail" and "Windows Computer"
5. Copy the generated 16-character password
6. Paste it in your `.env` file as `MAIL_PASSWORD`

### 3. Start Backend Server

```bash
cd rag_backend
npm install  # if not done already
npm run dev
```

The backend should log: **"Mail service is ready to send emails"**

## Frontend Integration

The Admin Dashboard automatically sends emails using the integrated mail service. No additional frontend configuration is needed.

### What Happens When Admin Sends Email:

1. Admin fills in candidate name and email
2. Admin selects department and generates links
3. Admin clicks "Send Email" button
4. Frontend makes API call to `/api/mail/admin/send-candidate-links`
5. Backend validates all required fields
6. Mail service sends HTML email via Gmail SMTP
7. User sees success message with email sent notification

## Email Template

The email includes these sections:

### Header
- Personalized greeting
- Department information

### Forms Section
Each form has:
- 📋 Form name and number
- Description
- Color-coded button with form link

**Forms included:**
1. 🔵 Candidate Portal (Primary)
2. 🟢 Employee Onboarding Form
3. 🟠 ESI Form
4. 🟣 EPF Form
5. 🔴 Nomination Form

### Important Notice
- Yellow banner highlighting importance
- Instructions to complete all forms
- HR contact information

### Footer
- Professional sign-off
- Disclaimer about automated message

## Supported Departments

- Engineering
- HR
- Admin
- Procurement
- Finance
- Operations

(Add more departments by editing the dropdown in AdminDashboard.tsx)

## Troubleshooting

### Email Not Sending

**Issue:** "Error sending email" message
- **Solution:** Check backend logs for specific error
- Verify `.env` file has correct `MAIL_USER`, `MAIL_PASSWORD`, `MAIL_FROM`
- Ensure Gmail App Password is correct (not your regular Gmail password)
- Check internet connectivity

### "Service unavailable" Error

**Issue:** Gmail SMTP service unreachable
- **Solution:** Verify Gmail SMTP settings:
  - Host: smtp.gmail.com
  - Port: 587
  - Service: gmail
  - Secure: false (uses STARTTLS)
- Check firewall/network settings

### Email Goes to Spam

**Issue:** Email received in spam folder
- **Solution:**
  - Add ramsingh69929@gmail.com to contacts
  - Ask recipient to mark as "Not Spam"
  - Check Gmail DKIM/SPF settings

### Candidate Can't Access Links

**Issue:** Links don't work in email
- **Solution:**
  - Verify frontend is deployed at correct URL
  - Check if candidate portal URLs are accessible
  - Ensure candidateId in URL is correct

## Best Practices

1. **Verify Email Before Sending**
   - Double-check candidate email address
   - Confirm department is correct

2. **Track Sent Emails**
   - Keep records of when emails were sent
   - Note candidate names and email addresses
   - Monitor form completion rates

3. **Follow Up**
   - If candidate doesn't complete within 2-3 days, send reminder
   - Provide support contact for technical issues

4. **Batch Sending**
   - Send emails in batches during business hours
   - Avoid sending too many at once

5. **Test First**
   - Send test email to yourself before production use
   - Verify all links work correctly
   - Check email formatting on different devices

## Future Enhancements

Potential improvements:
- [ ] Batch send emails to multiple candidates
- [ ] Email templates customization
- [ ] Schedule emails for later sending
- [ ] Resend email to candidates who haven't completed
- [ ] Email read receipts and tracking
- [ ] Custom branding in emails
- [ ] Multi-language support
- [ ] Attachments support (offer letters, etc.)

## Support & Documentation

For more information about mail service:
- See [MAIL_SERVICE.md](MAIL_SERVICE.md) for general mail service documentation
- Check backend logs for detailed error messages
- Review API response for specific validation errors

---

**Version:** 1.0
**Last Updated:** May 19, 2026
**Contact:** ramsingh69929@gmail.com
