import { z } from 'zod';

/** The native file input's field name. Upload is browser-only, so the form has no route action (REQ-033). */
export const UPLOAD_IMAGE_FIELD = 'imageFile';

export const UploadImageFileSchema = z.instanceof(File);
