# Comprehensive Implementation Plan: Project-Centric RBAC & Automated Finance Invoicing

This document outlines the architecture for migrating the application to a strictly project-centric, RBAC-secured model with Row-Level Security (RLS), and introducing AI-powered Invoice OCR for the Finance department.

## 1. Core Architecture Philosophy: The Project-Centric Model
Everything in the system (tasks, deliverables, billing, collections, invoices) revolves around a central Project. Access to a project's data is strictly governed by permissions granted by the PMG department and managed by Department Heads. If a user is not granted access to a project, they cannot see or interact with any relational data tied to it.

---

## 2. Global RBAC & Row-Level Security (RLS) implementation

### Database Schema Updates
1. **Enable RLS Globally**: Write a Prisma migration (migration.sql) that executes ALTER TABLE "tableName" ENABLE ROW LEVEL SECURITY; across all 68+ tables in the database.
2. **Policy Definitions**: Implement strict PostgreSQL CREATE POLICY statements.
   - Example: A user can only SELECT from pmg_billing_collection_entries if their employee ID exists in pmg_project_access for that project_id with isibility_level IN ('Financials', 'Full') AND is_active = true.

### Prisma Client & Middleware Updates
1. **RLS Wrapper**: Extend the Prisma client using prisma.().
2. **Context Injection**: Before executing queries, the wrapper will execute SET LOCAL request.jwt.claims = '{"empno": "...", "role": "..."}' inside a database transaction to ensure PostgreSQL natively applies the RLS policies.
3. **Route Refactoring**: Refactor all 32 Express routes to use this new secured Prisma client (eq.db) instead of the global, superuser Prisma instance.

---

## 3. Finance: Invoice OCR & Billing/Collection Data Entry

### Database Enhancements
Create a new model to store explicit billing and collection records, linking directly to the project:
`prisma
model ProjectFinanceRecord {
  id                String   @id @default(uuid())
  projectId         String   @map("project_id") // Relates to PmgProject
  recordType        String   // "BILLING" | "COLLECTION"
  invoiceNumber     String?  @map("invoice_number")
  date              DateTime
  particulars       String?
  amount            Float
  documentUrl       String?  @map("document_url") // Cloud storage link
  extractedMetadata Json?    @map("extracted_metadata") // Raw OCR data
  uploadedBy        String   @map("uploaded_by")
  createdAt         DateTime @default(now())
  
  @@index([projectId, recordType])
  @@map("project_finance_records")
}
`

### Backend API: OCR Pipeline
1. **File Upload Endpoint (POST /api/finance/invoice/upload)**:
   - Accepts multipart form data (PDF/Image).
   - Uploads the file to Supabase Storage or AWS S3.
2. **OCR Extraction Service**:
   - Integrate an OCR/Vision API (e.g., Google Cloud Vision, AWS Textract, or OpenAI GPT-4o Vision).
   - Parse the document to extract: Invoice Number, Date, Name/Particulars, and Amount.
3. **Save Endpoint (POST /api/finance/invoice/confirm)**:
   - Accepts the user-verified OCR data and saves it to ProjectFinanceRecord.

### Frontend UI Updates
1. **Finance Project Billing / Collections**:
   - Add a primary "Add Billing Record" / "Add Collection Record" button.
   - Ensure these buttons are hidden if the user's RBAC canEdit flag is false.
2. **OCR Upload Modal**:
   - Drag-and-drop zone for uploading invoice files.
   - Display a loading spinner with "Scanning Document..." while the OCR API runs.
3. **Verification Form**:
   - Auto-populate a form with the OCR results.
   - Allow the user to manually correct any misread fields (Invoice Number, Date, Amount, Particulars) before confirming and saving to the database.
