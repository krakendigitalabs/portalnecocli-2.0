import "server-only";
import { v2 as cloudinary } from "cloudinary";

type UploadPrivateMobilityDocumentInput = {
  buffer: Buffer;
  mimeType: string;
  folder: string;
  publicId: string;
  /** Solo para fotos de vehículo: se sube con `type: "upload"` y devuelve `publicUrl`. */
  isPublic?: boolean;
};

type StoredMobilityDocument = {
  storagePath: string;
  resourceType: "raw" | "image";
  format: string;
  publicUrl?: string;
};

function configureCloudinary() {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error("Cloudinary no está configurado.");
  }
  cloudinary.config({ cloud_name: cloudName, api_key: apiKey, api_secret: apiSecret });
}

export async function uploadPrivateMobilityDocument({
  buffer,
  mimeType,
  folder,
  publicId,
  isPublic = false,
}: UploadPrivateMobilityDocumentInput): Promise<StoredMobilityDocument> {
  configureCloudinary();
  const resourceType = mimeType === "application/pdf" ? "raw" : "image";

  const result = await new Promise<{
    public_id: string;
    resource_type: "raw" | "image";
    format: string;
    secure_url: string;
  }>((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder,
        public_id: publicId,
        type: isPublic ? "upload" : "authenticated",
        resource_type: resourceType,
        overwrite: false,
        invalidate: true,
      },
      (error, uploaded) => {
        if (error || !uploaded) {
          reject(error ?? new Error("Cloudinary no devolvió el documento."));
          return;
        }
        resolve({
          public_id: uploaded.public_id,
          resource_type: uploaded.resource_type as "raw" | "image",
          format: uploaded.format,
          secure_url: uploaded.secure_url,
        });
      },
    );
    stream.end(buffer);
  });

  return {
    storagePath: result.public_id,
    resourceType: result.resource_type,
    format: result.format,
    ...(isPublic ? { publicUrl: result.secure_url } : {}),
  };
}

export function getSignedMobilityDocumentUrl({
  publicId,
  resourceType,
  format,
  expiresInSeconds = 900,
}: {
  publicId: string;
  resourceType: "raw" | "image";
  format: string;
  expiresInSeconds?: number;
}): string {
  configureCloudinary();
  const expiresAt = Math.floor(Date.now() / 1000) + Math.max(60, expiresInSeconds);
  return cloudinary.utils.private_download_url(publicId, format, {
    resource_type: resourceType,
    type: "authenticated",
    expires_at: expiresAt,
    attachment: false,
  });
}
