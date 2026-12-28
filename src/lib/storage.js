import * as tus from 'tus-js-client';
import { supabase, supabaseUrl, supabaseKey } from './supabase';

export const BUCKETS = {
  video: 'film-videos',
  thumbnail: 'film-thumbnails',
  person: 'people-images',
};

// Must not exceed the bucket limit in supabase/schema.sql (50 MB on the free plan).
export const MAX_VIDEO_MB = Number(import.meta.env.VITE_MAX_VIDEO_MB) || 50;
const VIDEO_TYPES = ['video/mp4', 'video/webm'];
const CACHE_ONE_YEAR = '31536000';

export function publicUrl(bucket, path) {
  if (!supabase || !path) return null;
  return supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl;
}

export function validateVideo(file) {
  if (!VIDEO_TYPES.includes(file.type)) return 'Please choose an MP4 or WebM video.';
  if (file.size > MAX_VIDEO_MB * 1024 * 1024) {
    return `This video is ${(file.size / 1048576).toFixed(0)} MB. The limit is ${MAX_VIDEO_MB} MB, so please compress it first.`;
  }
  return null;
}

export function validateImage(file) {
  if (!file.type.startsWith('image/')) return 'Please choose a JPG, PNG or WebP image.';
  return null;
}

// Resizing in the browser keeps pages fast and storage small without a server.
async function resizeToWebp(file, maxDim) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', 0.85));
  if (!blob) throw new Error('Could not process this image.');
  return blob;
}

export async function uploadImage(bucket, file, maxDim = 1600) {
  const blob = await resizeToWebp(file, maxDim);
  const path = `${crypto.randomUUID()}.webp`;
  const { error } = await supabase.storage
    .from(bucket)
    .upload(path, blob, { contentType: 'image/webp', cacheControl: CACHE_ONE_YEAR });
  if (error) throw error;
  return path;
}

// Resumable (TUS) upload so large videos survive flaky connections and report progress.
export async function uploadVideo(file, onProgress) {
  const problem = validateVideo(file);
  if (problem) throw new Error(problem);

  const { data } = await supabase.auth.getSession();
  if (!data.session) throw new Error('Your session expired. Please sign in again.');

  const ext = file.type === 'video/webm' ? 'webm' : 'mp4';
  const path = `${crypto.randomUUID()}.${ext}`;

  await new Promise((resolve, reject) => {
    new tus.Upload(file, {
      endpoint: `${supabaseUrl}/storage/v1/upload/resumable`,
      retryDelays: [0, 3000, 5000, 10000, 20000],
      headers: { authorization: `Bearer ${data.session.access_token}`, apikey: supabaseKey },
      uploadDataDuringCreation: true,
      removeFingerprintOnSuccess: true,
      chunkSize: 6 * 1024 * 1024,
      metadata: {
        bucketName: BUCKETS.video,
        objectName: path,
        contentType: file.type,
        cacheControl: CACHE_ONE_YEAR,
      },
      onError: reject,
      onProgress: (sent, total) => onProgress?.(Math.round((sent / total) * 100)),
      onSuccess: resolve,
    }).start();
  });

  return path;
}

export async function removeFile(bucket, path) {
  if (!supabase || !path) return;
  await supabase.storage.from(bucket).remove([path]);
}
