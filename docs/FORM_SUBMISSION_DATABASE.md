# Form Submission Database Integration Guide

## Overview

This guide explains the complete setup for storing form submissions in a PostgreSQL database. Previously, form data was only stored in the browser's localStorage. Now, when candidates submit forms, the data is automatically saved to both localStorage (as backup) and the backend database.

## Architecture

### Flow Diagram
```
Candidate Submits Form
         ↓
FormSubmitHeader.tsx
         ↓
    ┌─────────────┬──────────────┐
    ↓             ↓
localStorage    Backend API
(Backup)        (Main Storage)
                     ↓
              PostgreSQL Database
```

## Database Models

### 1. **OnboardingSubmission**
Stores employee onboarding/personal information forms

```sql
Table: OnboardingSubmission
- id: String (UUID) - Primary Key
- name: String
- email: String
- department: String (nullable)
- formData: JSON
- status: String ("Pending", "Approved", "Rejected")
- submittedAt: DateTime
- updatedAt: DateTime
```

### 2. **ESISubmission**
Stores ESI (Employee State Insurance) Form submissions

```sql
Table: ESISubmission
- id: String (UUID) - Primary Key
- candidateId: String
- name: String
- email: String
- formData: JSON (complete ESI form data)
- status: String ("Pending", "Approved", "Rejected")
- submittedAt: DateTime
- updatedAt: DateTime
- createdAt: DateTime
```

### 3. **EPFSubmission**
Stores EPF (Employee Provident Fund) Form submissions

```sql
Table: EPFSubmission
- id: String (UUID) - Primary Key
- candidateId: String
- name: String
- email: String
- formData: JSON (complete EPF form data)
- status: String ("Pending", "Approved", "Rejected")
- submittedAt: DateTime
- updatedAt: DateTime
- createdAt: DateTime
```

### 4. **NominationSubmission**
Stores Nomination and Declaration Form submissions

```sql
Table: NominationSubmission
- id: String (UUID) - Primary Key
- candidateId: String
- name: String
- email: String
- formData: JSON (complete Nomination form data)
- status: String ("Pending", "Approved", "Rejected")
- submittedAt: DateTime
- updatedAt: DateTime
- createdAt: DateTime
```

## Backend API Endpoints

### Onboarding Form Endpoints

**Submit Form**
```
POST /api/forms/onboarding/submit
Content-Type: application/json

{
  "candidateId": "cand_12345",
  "name": "John Doe",
  "email": "john@example.com",
  "department": "Engineering",
  "formData": { ...complete form object }
}

Response: { success: true, data: submission }
```

**Get Single Submission**
```
GET /api/forms/onboarding/{candidateId}

Response: { success: true, data: submission }
```

**Get All Submissions**
```
GET /api/forms/onboarding?status=Pending

Query Parameters:
- status: "Pending", "Approved", "Rejected" (optional)

Response: { success: true, data: [submissions] }
```

**Update Status**
```
PATCH /api/forms/onboarding/{candidateId}/status
Content-Type: application/json

{
  "status": "Approved"
}

Response: { success: true, data: updated_submission }
```

### ESI Form Endpoints

**Submit Form**
```
POST /api/forms/esi/submit
Content-Type: application/json

{
  "candidateId": "cand_12345",
  "name": "John Doe",
  "email": "john@example.com",
  "formData": { ...complete ESI form }
}

Response: { success: true, data: submission }
```

**Get Submission**
```
GET /api/forms/esi/{candidateId}

Response: { success: true, data: submission }
```

**Get All ESI Submissions**
```
GET /api/forms/esi?status=Pending

Response: { success: true, data: [submissions] }
```

**Update Status**
```
PATCH /api/forms/esi/{submissionId}/status

{
  "status": "Approved"
}

Response: { success: true, data: updated_submission }
```

### EPF Form Endpoints

**Submit Form**
```
POST /api/forms/epf/submit

{
  "candidateId": "cand_12345",
  "name": "John Doe",
  "email": "john@example.com",
  "formData": { ...complete EPF form }
}
```

**Get Submission**
```
GET /api/forms/epf/{candidateId}
```

**Get All EPF Submissions**
```
GET /api/forms/epf?status=Pending
```

**Update Status**
```
PATCH /api/forms/epf/{submissionId}/status

{
  "status": "Approved"
}
```

### Nomination Form Endpoints

**Submit Form**
```
POST /api/forms/nomination/submit

{
  "candidateId": "cand_12345",
  "name": "John Doe",
  "email": "john@example.com",
  "formData": { ...complete Nomination form }
}
```

**Get Submission**
```
GET /api/forms/nomination/{candidateId}
```

**Get All Nominations**
```
GET /api/forms/nomination?status=Pending
```

**Update Status**
```
PATCH /api/forms/nomination/{submissionId}/status

{
  "status": "Approved"
}
```

### Get All Candidate Submissions

**Get All Forms for One Candidate**
```
GET /api/forms/candidate/{candidateId}/all

Response: {
  success: true,
  data: {
    onboarding: {...},
    esi: {...},
    epf: {...},
    nomination: {...}
  }
}
```

## Frontend Service API

### Import the service
```typescript
import {
  submitESIFormToBackend,
  submitEPFFormToBackend,
  submitNominationFormToBackend,
  getCandidateAllSubmissions,
  getAllESISubmissions,
  // ... and more
} from "@/services/formSubmissionApi";
```

### Available Functions

#### Submit Functions
- `submitOnboardingFormToBackend(candidateId, formData)`
- `submitESIFormToBackend(candidateId, name, email, formData)`
- `submitEPFFormToBackend(candidateId, name, email, formData)`
- `submitNominationFormToBackend(candidateId, name, email, formData)`

#### Get Single Submission
- `getOnboardingSubmission(candidateId)`
- `getESISubmission(candidateId)`
- `getEPFSubmission(candidateId)`
- `getNominationSubmission(candidateId)`

#### Get All Submissions
- `getAllOnboardingSubmissions(status?)`
- `getAllESISubmissions(status?)`
- `getAllEPFSubmissions(status?)`
- `getAllNominationSubmissions(status?)`
- `getCandidateAllSubmissions(candidateId)`

#### Update Status
- `updateOnboardingStatus(candidateId, status)`
- `updateESIStatus(submissionId, status)`
- `updateEPFStatus(submissionId, status)`
- `updateNominationStatus(submissionId, status)`

## How It Works

### When Candidate Submits a Form

1. **User clicks "Submit" button** on any form (ESI, EPF, Nomination)
2. **FormSubmitHeader** component handles the submission:
   ```typescript
   const handleSave = async () => {
     const data = getCurrentData();
     
     // 1. Save to localStorage (backup)
     localStorage.setItem(key, JSON.stringify(data));
     
     // 2. Send to backend
     if (formType === "esi") {
       await submitESIFormToBackend(candidateId, name, email, data);
     }
     // ... similar for EPF and Nomination
     
     // 3. Show success message
     alert("Form submitted successfully!");
   }
   ```

3. **Backend processes request**:
   - Validates all required fields
   - Creates a new database record
   - Sets status to "Pending" by default
   - Returns submission ID

4. **Data is now available for**:
   - HR Admin review
   - Status updates
   - Master data extraction
   - Reporting and analytics

## Admin Dashboard Integration

### After Admin Approves Form

Previously:
- Admin had to manually check localStorage
- Then save to employee master data

Now:
1. **Admin reviews submission** via /api endpoint
2. **Updates status** to "Approved"
3. **Form moves to Master Data** automatically
4. **Candidate can see status** in their portal

### Admin Functions

#### Get All Pending Forms
```javascript
const pendingForms = await getAllESISubmissions("Pending");
```

#### Approve a Form
```javascript
await updateESIStatus(submissionId, "Approved");
```

#### Reject a Form
```javascript
await updateESIStatus(submissionId, "Rejected");
```

## Setup Instructions

### 1. Database Configuration

Ensure your `.env` file has:
```
DATABASE_URL="postgresql://user:password@localhost:5433/rag_db"
```

### 2. Run Migrations

```bash
cd rag_backend
npx prisma migrate dev --name add_form_submissions
```

### 3. Start Backend Server

```bash
npm run dev
```

You should see:
```
✓ Generated Prisma Client
Database migrated successfully
Mail service is ready to send emails
```

### 4. Frontend Service Ready

The frontend service (`formSubmissionApi.ts`) is already configured and ready to use.

## Usage Examples

### Example 1: Auto-save on Submit
When a candidate submits an ESI form, the FormSubmitHeader automatically:

```typescript
// From ESIForm1.tsx
<FormSubmitHeader
  formTitle="ESI Form - 1"
  storageKeyPrefix="esi_submission_"
  formType="esi"
  candidateName={form.name}
  candidateEmail={form.presentEmail}
  getCurrentData={() => form}
/>
```

### Example 2: Admin Fetches All Submissions
```typescript
const submissions = await getAllESISubmissions("Pending");
submissions.data.forEach(sub => {
  console.log(`${sub.name} - ${sub.status}`);
});
```

### Example 3: Admin Approves and Moves to Master
```typescript
// Get the submission
const submission = await getESISubmission(candidateId);

// Update status
await updateESIStatus(submission.id, "Approved");

// Add to Employee Master Data
const employee = await addToEmployeeMaster(
  submission.candidateId,
  submission.formData
);
```

## Database Backup & Recovery

### Backup Database
```bash
pg_dump rag_db > backup.sql
```

### Restore Database
```bash
psql rag_db < backup.sql
```

## Performance Considerations

### Indexing
The database automatically indexes on:
- `candidateId` - Fast candidate lookups
- `status` - Fast filtering by status
- `submittedAt` - Time-based queries
- `email` - Email-based searches

### Query Optimization
- Get single submission: O(1) lookup
- Get all by status: Uses indexed status field
- Aggregate data: JSON field is queryable

### Storage
- Each form stores data as JSON (flexible schema)
- Average submission size: ~50-100 KB
- Estimated for 1000 candidates: ~50-100 MB

## Troubleshooting

### Forms Not Saving to Database
**Problem:** Forms save to localStorage but not to backend
**Solutions:**
1. Check backend is running: `npm run dev`
2. Check database connection: `DATABASE_URL` in `.env`
3. Check browser console for API errors
4. Verify Prisma migrations ran: `npx prisma migrate status`

### Database Connection Error
**Problem:** "Datasource "db" does not have a `url` defined"
**Solution:**
```bash
# Make sure .env file exists with:
DATABASE_URL="postgresql://user:password@localhost:5433/rag_db"
```

### Prisma Client Error
**Problem:** "@prisma/client does not have export named..."
**Solution:**
```bash
cd rag_backend
npx prisma generate
```

### Status Not Updating
**Problem:** Update request succeeds but status doesn't change
**Solution:**
1. Verify correct submissionId (not candidateId for some forms)
2. Check database directly:
```bash
npx prisma studio  # Opens database browser
```

## Future Enhancements

- [ ] Implement audit logging
- [ ] Add form version tracking
- [ ] Create form history/change log
- [ ] Add document attachments
- [ ] Enable bulk status updates
- [ ] Create form templates
- [ ] Add conditional field logic
- [ ] Export submissions to Excel/PDF
- [ ] Email notifications on status change
- [ ] Multi-language support

## Support

For issues or questions:
1. Check the troubleshooting section above
2. Review Prisma documentation: https://www.prisma.io/docs/
3. Check PostgreSQL logs: Check your database provider logs
4. Open an issue with error details and logs

---

**Version:** 1.0
**Last Updated:** May 19, 2026
**Database:** PostgreSQL
**ORM:** Prisma
