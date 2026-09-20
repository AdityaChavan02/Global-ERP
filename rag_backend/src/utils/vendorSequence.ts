import { PrismaClient } from "@prisma/client";
import { DEFAULT_ORG_ID } from "../config/defaultOrg";

const prisma = new PrismaClient();

/**
 * Generates the next sequential vendor ID in the format VEN-XXXX
 * where XXXX is a zero-padded 4-digit number
 * 
 * @returns Promise<string> - The next vendor ID (e.g., "VEN-0001", "VEN-0002", etc.)
 */
export async function generateNextVendorId(): Promise<string> {
  // Use a transaction to ensure atomic read-increment-write operation
  const result = await prisma.$transaction(async (tx) => {
    // Try to get the existing sequence record
    let sequence = await tx.vendorSequence.findFirst();

    if (!sequence) {
      // If no sequence exists, create one starting at 0
      sequence = await tx.vendorSequence.create({
        data: {
          lastNum: 0,
          organizationId: DEFAULT_ORG_ID,
        },
      });
    }

    // Increment the sequence number
    const nextNum = sequence.lastNum + 1;

    // Update the sequence record with the new number
    await tx.vendorSequence.update({
      where: { id: sequence.id },
      data: { lastNum: nextNum },
    });

    // Format as VEN-XXXX with zero-padding
    const vendorId = `VEN-${String(nextNum).padStart(4, "0")}`;
    
    return vendorId;
  });

  return result;
}
