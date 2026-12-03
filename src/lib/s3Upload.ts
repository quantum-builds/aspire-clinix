import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import s3 from "@/config/s3-config";

function getBucket(): string {
  const bucket = process.env.AWS_BUCKET_NAME;
  if (!bucket) throw new Error("AWS_BUCKET_NAME is not configured");
  return bucket;
}

/** Uploads a server-generated buffer to the private bucket. */
export async function uploadBufferToS3(
  key: string,
  body: Buffer,
  contentType: string,
  contentDisposition?: string,
): Promise<void> {
  await s3.send(
    new PutObjectCommand({
      Bucket: getBucket(),
      Key: key,
      Body: body,
      ContentType: contentType,
      ...(contentDisposition ? { ContentDisposition: contentDisposition } : {}),
    }),
  );
}

/** Short-lived presigned GET URL. Pass `downloadName` to force a download. */
export async function getPresignedGetUrl(
  key: string,
  expiresIn: number,
  downloadName?: string,
): Promise<string> {
  return getSignedUrl(
    s3,
    new GetObjectCommand({
      Bucket: getBucket(),
      Key: key,
      ...(downloadName
        ? {
            ResponseContentDisposition: `attachment; filename="${downloadName.replace(/[^a-zA-Z0-9._-]/g, "")}"`,
          }
        : {}),
    }),
    { expiresIn },
  );
}

export async function deleteFromS3(key: string): Promise<void> {
  await s3.send(new DeleteObjectCommand({ Bucket: getBucket(), Key: key }));
}
