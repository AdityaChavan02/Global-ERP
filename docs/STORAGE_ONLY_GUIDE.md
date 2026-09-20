# ⚡ Supabase Storage - Document Storage Guide

## Overview

All documents received via department forms (employee onboarding, ESI, EPF, nomination, procurement, export, etc.) are stored exclusively in **Supabase Storage** inside the dedicated bucket: `documents-received-via-form`.

---

## ⚡ Configuration

- ✅ **Supabase Bucket**: `documents-received-via-form`
- ✅ **Public URL**: `https://uncusrulahoaibshpioa.supabase.co/storage/v1/object/public/documents-received-via-form`
- ✅ **PostgreSQL Database**: Stores form metadata & Supabase file URL references

---

## 🔑 Environment Variables (`.env`)

```env
SUPABASE_URL=https://uncusrulahoaibshpioa.supabase.co
SUPABASE_SERVICE_KEY=<your-service-role-key>
SUPABASE_DOCUMENTS_BUCKET=documents-received-via-form
```

---

## 📡 Backend Upload Routes

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/storage-only/test` | Test Supabase Storage connection |
| POST | `/api/storage-only/upload` | Upload form document to Supabase bucket |
| GET | `/api/storage-only/files` | List uploaded files in Supabase bucket |
| DELETE | `/api/storage-only/files/:path` | Delete document from Supabase bucket |

---

## 💡 Frontend Usage

```typescript
import { uploadFile, uploadPDF, uploadImage, deleteFile } from '@/app/utils/supabaseStorage';

// Upload PDF document
const handleUpload = async (file: File) => {
  const result = await uploadPDF(file, (progress) => {
    console.log(`Upload progress: ${progress}%`);
  });

  console.log('Supabase File URL:', result.downloadURL);
  console.log('Supabase Storage Path:', result.storagePath);
};
```
