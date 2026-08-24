# ⚡ Cloudflare R2 Storage - Document Storage Guide

## Overview

Firebase Storage and Emulator have been **completely removed**.  
All documents received via department forms (onboarding, ESI, EPF, nomination, procurement, etc.) are now stored in **Cloudflare R2 Object Storage** inside the dedicated bucket: `documents-received-via-form`.

---

## ⚡ What You Have:

- ✅ **Cloudflare R2 Bucket**: `documents-received-via-form`
- ✅ **Public URL**: `https://pub-ae79a97c50a34a4bad21560273e7f126.r2.dev`
- ✅ **PostgreSQL Database**: Stores form metadata & file URL references
- ❌ **Firebase Storage & Emulators**: Completely removed

---

## 🔑 Environment Variables (`.env`)

```env
# ─── Cloudflare R2 - Department Form Documents ──────────────────────────────
R2_DOCUMENTS_BUCKET_NAME=documents-received-via-form
R2_DOCUMENTS_PUBLIC_URL=https://pub-ae79a97c50a34a4bad21560273e7f126.r2.dev

# Cloudflare Credentials (shared with RAG storage)
R2_ACCOUNT_ID=a3cd9cf2c25c91200e56ccba812dccef
R2_ACCESS_KEY_ID=f6ab0f4b01d4db6f56be141335f6b7d1
R2_SECRET_ACCESS_KEY=55f59c0e3d5fe9f10bb729f16fa49464c9ca43122c99ff6f82c7b1ec0145bf40
```

---

## 📡 Backend Upload Routes:

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/storage-only/test` | Test Cloudflare R2 connection |
| POST | `/api/storage-only/upload` | Upload form document to R2 bucket |
| GET | `/api/storage-only/files` | List uploaded files in R2 bucket |
| DELETE | `/api/storage-only/files/:path` | Delete document from R2 bucket |

---

## 💡 Frontend Usage:

```typescript
import { uploadToStorage, uploadPDFToStorage } from '@/app/utils/storageOnly';

// Upload PDF document
const handleUpload = async (file: File) => {
  const result = await uploadPDFToStorage(file, (progress) => {
    console.log(`Upload progress: ${progress}%`);
  });

  console.log('R2 File URL:', result.downloadURL);
  console.log('R2 Storage Path:', result.storagePath);
};
```
