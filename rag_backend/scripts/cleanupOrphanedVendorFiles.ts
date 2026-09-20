import { PrismaClient } from '@prisma/client';
import { storage } from '../src/config/firebase-admin';

const prisma = new PrismaClient();

async function cleanupOrphanedVendorFiles() {
  console.log('Starting cleanup of orphaned vendor files...');

  try {
    // 1. Fetch all VendorRegistrationData
    const allRegistrationData = await prisma.vendorRegistrationData.findMany({
      select: { formData: true }
    });

    // 2. Fetch all VendorDocument
    const allVendorDocuments = await prisma.vendorDocument.findMany({
      select: { fileUrl: true }
    });

    const activeFileUrls = new Set<string>();

    // Extract from formData
    for (const data of allRegistrationData) {
      const formData = data.formData as any;
      if (formData && formData.uploadedFiles) {
        Object.values(formData.uploadedFiles).forEach((file: any) => {
          if (file && file.downloadURL) activeFileUrls.add(file.downloadURL);
          if (file && file.storagePath) activeFileUrls.add(file.storagePath);
          if (typeof file === 'string') activeFileUrls.add(file);
        });
      }
    }

    // Extract from VendorDocument
    for (const doc of allVendorDocuments) {
      if (doc.fileUrl) {
        activeFileUrls.add(doc.fileUrl);
      }
    }

    console.log(`Found ${activeFileUrls.size} active file references in the database.`);

    // 3. List all files in Firebase Storage under 'Procurement/Vendor Documents/'
    const bucket = storage.bucket();
    const prefix = 'Procurement/Vendor Documents/';
    
    console.log(`Scanning Firebase Storage bucket: ${bucket.name} with prefix: ${prefix}`);
    
    // getFiles returns an array where the first element is an array of File objects
    const [files] = await bucket.getFiles({ prefix });
    
    console.log(`Found ${files.length} total files in Storage under the prefix.`);

    let deletedCount = 0;

    for (const file of files) {
      // file.name is the full path in storage, e.g. "Procurement/Vendor Documents/req-id/doc.pdf"
      const storagePath = file.name;
      
      // We also need to check if any activeFileUrl includes this storagePath or vice versa
      // because DB might store full download URLs instead of storagePaths.
      let isOrphan = true;
      for (const activeUrl of activeFileUrls) {
        if (activeUrl.includes(storagePath) || storagePath.includes(activeUrl)) {
          isOrphan = false;
          break;
        }
      }

      if (isOrphan) {
        console.log(`🗑️ Deleting orphaned file: ${storagePath}`);
        await file.delete();
        deletedCount++;
      }
    }

    console.log(`Cleanup complete. Deleted ${deletedCount} orphaned files.`);

  } catch (error) {
    console.error('Error during cleanup:', error);
  } finally {
    await prisma.$disconnect();
  }
}

// Execute the script
cleanupOrphanedVendorFiles().then(() => {
    process.exit(0);
}).catch((error) => {
    console.error(error);
    process.exit(1);
});
