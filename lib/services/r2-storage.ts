/**
 * Cloudflare R2 Storage Service
 *
 * Handles file uploads to Cloudflare R2 for resume storage.
 * Uses AWS SDK S3 client for S3-compatible API.
 *
 */

import {
  DeleteObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { storageLogger } from "./logger";
import { UserError } from "./user-error";

import { hasZipMagicBytes, validateCodebaseArchiveFile } from "../utils/file-validation";
export { hasZipMagicBytes, validateResumeFile, validateCodebaseArchiveFile, MAX_CODEBASE_ARCHIVE_BYTES } from "../utils/file-validation";

/**
 * Create S3 client configured for Cloudflare R2
 */
function getR2Client(): S3Client {
  return new S3Client({
    region: "auto",
    endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: process.env.R2_ACCESS_KEY_ID!,
      secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
    },
    // Use path-style addressing instead of virtual-hosted-style
    forcePathStyle: true,
  });
}

/**
 * Generate a unique filename for the resume
 */
function generateResumeKey(
  candidateId: string,
  originalFilename: string,
): string {
  const timestamp = Date.now();
  const ext = originalFilename.split(".").pop() || "pdf";
  const sanitizedExt = ext.toLowerCase().replace(/[^a-z0-9]/g, "");
  return `resumes/${candidateId}/${timestamp}.${sanitizedExt}`;
}

/**
 * Extract the file key from a resume URL
 */
export function extractKeyFromResumeUrl(url: string): string | null {
  try {
    const urlObj = new URL(url);
    // Handle both R2 public URL and custom domain
    const pathname = urlObj.pathname;
    // Remove leading slash and bucket name if present
    let key = pathname.startsWith("/") ? pathname.slice(1) : pathname;
    // If the URL includes the bucket name, remove it
    if (key.startsWith(`${process.env.R2_BUCKET_NAME}/`)) {
      key = key.slice(process.env.R2_BUCKET_NAME!.length + 1);
    }
    return key;
  } catch {
    // Not a URL: the value is already the key (older records, imports)
    const key = url.replace(/^\/+/, "");
    return key || null;
  }
}

/**
 * Public URL of a resume. Uploads store the full public URL; a bare R2 key
 * (older records, imported data) is turned into one here.
 */
export function resumePublicUrl(value: string): string {
  if (/^https?:\/\//i.test(value)) return value;

  const base = (
    process.env.R2_PUBLIC_URL ||
    `https://${process.env.R2_BUCKET_NAME}.${process.env.R2_ACCOUNT_ID}.r2.dev`
  ).replace(/\/+$/, "");

  return `${base}/${value.replace(/^\/+/, "")}`;
}

/**
 * Upload a file to Cloudflare R2
 *
 * @param file - The file to upload
 * @param candidateId - The candidate ID for organizing files
 * @returns The public URL of the uploaded file
 */
export async function uploadResumeToR2(
  file: File,
  candidateId: string,
): Promise<string> {
  const client = getR2Client();
  const key = generateResumeKey(candidateId, file.name);

  // Read file as ArrayBuffer then convert to Uint8Array
  const fileBuffer = await file.arrayBuffer();
  const fileBody = new Uint8Array(fileBuffer);

  const command = new PutObjectCommand({
    Bucket: process.env.R2_BUCKET_NAME,
    Key: key,
    Body: fileBody,
    ContentType: file.type || "application/octet-stream",
    ContentLength: file.size,
  });

  try {
    await client.send(command);
  } catch (error) {
    storageLogger.error("R2 upload failed", { error, candidateId, key });
    throw new Error(
      `Failed to upload file to R2: ${
        error instanceof Error ? error.message : "Unknown error"
      }`,
    );
  }

  // Return the public URL
  if (process.env.R2_PUBLIC_URL) {
    return `${process.env.R2_PUBLIC_URL}/${key}`;
  }

  // Fallback to R2.dev public URL (requires public bucket)
  return `https://${process.env.R2_BUCKET_NAME}.${process.env.R2_ACCOUNT_ID}.r2.dev/${key}`;
}

/**
 * Delete a file from Cloudflare R2
 *
 * @param key - The file key to delete
 */
export async function deleteFileFromR2(key: string): Promise<void> {
  const client = getR2Client();

  const command = new DeleteObjectCommand({
    Bucket: process.env.R2_BUCKET_NAME,
    Key: key,
  });

  try {
    await client.send(command);
  } catch (error) {
    // Ignore 404 errors (file already deleted)
    if (error instanceof Error && error.name !== "NoSuchKey") {
      storageLogger.error("R2 delete failed", { error, key });
      throw new Error(
        `Failed to delete file from R2: ${
          error instanceof Error ? error.message : "Unknown error"
        }`,
      );
    }
  }
}

/**
 * Delete a resume by its URL
 *
 * @param resumeUrl - The resume URL to delete
 */
export async function deleteResumeFromR2(resumeUrl: string): Promise<void> {
  const key = extractKeyFromResumeUrl(resumeUrl);
  if (key) {
    await deleteFileFromR2(key);
  }
}

function sanitizeZipFilename(originalFilename: string): string {
  const base = originalFilename
    .replace(/\.zip$/i, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return `${base || "codebase"}.zip`;
}

/**
 * Upload a validated ZIP codebase archive to Cloudflare R2.
 */
export async function uploadCodebaseArchiveToR2(file: File): Promise<{
  url: string;
  name: string;
  size: number;
}> {
  const check = validateCodebaseArchiveFile(file);
  if (!check.valid) {
    throw new UserError(check.error ?? "Archivio ZIP non valido");
  }

  const fileBuffer = await file.arrayBuffer();
  const fileBody = new Uint8Array(fileBuffer);

  if (!hasZipMagicBytes(fileBody)) {
    throw new UserError("Il file non è un archivio ZIP valido");
  }

  const safeName = sanitizeZipFilename(file.name);
  const key = `exercises/codebase/${Date.now()}-${crypto.randomUUID()}/${safeName}`;
  const client = getR2Client();

  const command = new PutObjectCommand({
    Bucket: process.env.R2_BUCKET_NAME,
    Key: key,
    Body: fileBody,
    ContentType: "application/zip",
    ContentDisposition: `attachment; filename="${safeName}"`,
    ContentLength: file.size,
  });

  try {
    await client.send(command);
  } catch (error) {
    storageLogger.error("R2 codebase archive upload failed", { error, key });
    throw new Error(
      `Failed to upload codebase archive to R2: ${
        error instanceof Error ? error.message : "Unknown error"
      }`,
    );
  }

  const url = process.env.R2_PUBLIC_URL
    ? `${process.env.R2_PUBLIC_URL.replace(/\/+$/, "")}/${key}`
    : `https://${process.env.R2_BUCKET_NAME}.${process.env.R2_ACCOUNT_ID}.r2.dev/${key}`;

  return { url, name: file.name, size: file.size };
}

/**
 * Delete a codebase ZIP archive from Cloudflare R2 by its URL.
 */
export async function deleteCodebaseArchiveFromR2(
  archiveUrl: string,
): Promise<void> {
  const key = extractKeyFromResumeUrl(archiveUrl);
  if (key) {
    await deleteFileFromR2(key);
  }
}
