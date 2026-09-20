process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
import dotenv from 'dotenv';
dotenv.config();
import { S3Client, PutObjectCommand, DeleteObjectCommand, ListObjectsV2Command, GetObjectCommand } from '@aws-sdk/client-s3';
import { Readable } from 'stream';
import * as fs from 'fs';

const getAccountID = () => process.env.R2_ACCOUNT_ID || '';
const getAccessKeyId = () => process.env.R2_ACCESS_KEY_ID || '';
const getSecretAccessKey = () => process.env.R2_SECRET_ACCESS_KEY || '';

export const r2DocumentsBucket = process.env.R2_DOCUMENTS_BUCKET_NAME || 'documents-received-via-form';
export const r2DocumentsPublicUrl = (process.env.R2_DOCUMENTS_PUBLIC_URL || 'https://pub-ae79a97c50a34a4bad21560273e7f126.r2.dev').replace(/\/$/, '');

// Initialize S3 Client targeting Cloudflare R2 Endpoint
export const r2Client = new S3Client({
    region: 'auto',
    endpoint: `https://${getAccountID()}.r2.cloudflarestorage.com`,
    credentials: {
        accessKeyId: getAccessKeyId(),
        secretAccessKey: getSecretAccessKey(),
    },
});

/**
 * Upload a document buffer to Cloudflare R2
 */
export async function uploadToR2(
    fileBuffer: Buffer,
    originalName: string,
    mimeType: string,
    folder: string = 'documents'
) {
    const timestamp = Date.now();
    const safeOriginalName = originalName.replace(/[^a-zA-Z0-9._-]/g, '_');
    const storagePath = `${folder}/${timestamp}_${safeOriginalName}`;

    const command = new PutObjectCommand({
        Bucket: r2DocumentsBucket,
        Key: storagePath,
        Body: fileBuffer,
        ContentType: mimeType,
    });

    await r2Client.send(command);

    const downloadURL = `${r2DocumentsPublicUrl}/${storagePath}`;

    return {
        downloadURL,
        storagePath,
        filename: originalName,
        size: fileBuffer.length,
        type: mimeType,
        folder,
        bucket: r2DocumentsBucket
    };
}

/**
 * Delete a document from Cloudflare R2 by key/storagePath
 */
export async function deleteFromR2(storagePath: string) {
    const command = new DeleteObjectCommand({
        Bucket: r2DocumentsBucket,
        Key: storagePath,
    });

    await r2Client.send(command);
    return true;
}

/**
 * List files in Cloudflare R2 bucket with optional folder prefix
 */
export async function listR2Files(prefix: string = '', bucketName?: string) {
    const command = new ListObjectsV2Command({
        Bucket: bucketName || r2DocumentsBucket,
        Prefix: prefix,
    });

    const response = await r2Client.send(command);
    const contents = response.Contents || [];

    return contents.map((item) => ({
        key: item.Key || '',
        size: item.Size || 0,
        lastModified: item.LastModified ? item.LastModified.toISOString() : null,
        downloadURL: `${r2DocumentsPublicUrl}/${item.Key}`,
    }));
}

/**
 * Download a file from Cloudflare R2 to a local destination file path
 */
export async function downloadFromR2(storagePath: string, destinationPath: string, bucketName?: string): Promise<void> {
    const targetBucket = bucketName || r2DocumentsBucket;
    const command = new GetObjectCommand({
        Bucket: targetBucket,
        Key: storagePath,
    });

    const response = await r2Client.send(command);
    if (!response.Body) {
        throw new Error(`Empty body returned for R2 object: ${storagePath}`);
    }

    const stream = response.Body as Readable;
    const writeStream = fs.createWriteStream(destinationPath);

    await new Promise<void>((resolve, reject) => {
        stream.pipe(writeStream);
        stream.on('error', reject);
        writeStream.on('finish', () => resolve());
        writeStream.on('error', reject);
    });
}
