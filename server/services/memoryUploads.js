import { Readable } from 'node:stream';
import { google } from 'googleapis';
import sharp from 'sharp';

const GUEST_PHOTOS_FOLDER_ID = process.env.GUEST_PHOTOS_FOLDER_ID;
const PENDING_FOLDER_ID = process.env.GUEST_PHOTOS_PENDING_FOLDER_ID;

const getDrive = () => {
  const rawJson = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  const base64Json = process.env.GOOGLE_SERVICE_ACCOUNT_JSON_BASE64;
  const clientEmail = process.env.GOOGLE_DRIVE_CLIENT_EMAIL;
  const privateKey = process.env.GOOGLE_DRIVE_PRIVATE_KEY;

  let credentials;
  try {
    if (rawJson) {
      credentials = JSON.parse(rawJson.trim());
    } else if (base64Json) {
      credentials = JSON.parse(Buffer.from(base64Json, 'base64').toString('utf8'));
    } else if (clientEmail && privateKey) {
      credentials = {
        client_email: clientEmail,
        private_key: privateKey.replace(/\\n/g, '\n'),
      };
    }
  } catch {
    const error = new Error('GOOGLE_SERVICE_ACCOUNT_JSON is invalid. Store the complete service-account JSON as one environment value.');
    error.code = 'DRIVE_CREDENTIALS_INVALID';
    throw error;
  }

  if (!credentials?.client_email || !credentials.private_key) {
    const error = new Error('Google Drive service-account credentials are not configured. Add GOOGLE_SERVICE_ACCOUNT_JSON or GOOGLE_DRIVE_CLIENT_EMAIL and GOOGLE_DRIVE_PRIVATE_KEY.');
    error.code = 'DRIVE_CREDENTIALS_MISSING';
    throw error;
  }

  const auth = new google.auth.GoogleAuth({
    credentials,
    scopes: ['https://www.googleapis.com/auth/drive'],
  });

  return google.drive({ version: 'v3', auth });
};

const ensureConfigured = () => {
  if (!GUEST_PHOTOS_FOLDER_ID) {
    throw new Error('GUEST_PHOTOS_FOLDER_ID is not configured.');
  }
};

export const uploadPendingPhotos = async (files) => {
  ensureConfigured();
  const drive = getDrive();

  if (!PENDING_FOLDER_ID) {
    throw new Error('GUEST_PHOTOS_PENDING_FOLDER_ID is not configured.');
  }

  const uploaded = [];
  for (const file of files) {
    if (!file.mimetype?.startsWith('image/')) {
      throw new Error(`Unsupported file: ${file.originalname}`);
    }

    let image;
    try {
      image = await sharp(file.buffer, { failOn: 'error' })
        .rotate()
        .jpeg({ quality: 88, progressive: true })
        .toBuffer();
    } catch {
      throw new Error(`The image could not be read: ${file.originalname}`);
    }

    const filename = `${Date.now()}-${file.originalname.replace(/[^a-zA-Z0-9.-]/g, '_').replace(/\.[^.]+$/, '')}.jpg`;
    const response = await drive.files.create({
      requestBody: {
        name: filename,
        mimeType: 'image/jpeg',
        parents: [PENDING_FOLDER_ID],
      },
      media: {
        mimeType: 'image/jpeg',
        body: Readable.from(image),
      },
      fields: 'id,name,createdTime,mimeType,size',
    });

    uploaded.push(response.data);
  }

  return uploaded;
};

export const listPendingPhotos = async () => {
  ensureConfigured();
  if (!PENDING_FOLDER_ID) {
    throw new Error('GUEST_PHOTOS_PENDING_FOLDER_ID is not configured.');
  }

  const drive = getDrive();
  const response = await drive.files.list({
    q: `'${PENDING_FOLDER_ID}' in parents and trashed=false and mimeType contains 'image/'`,
    fields: 'files(id,name,createdTime,mimeType,size)',
    pageSize: 100,
    orderBy: 'createdTime desc',
  });

  return (response.data.files || []).map((file) => ({
    ...file,
    url: `https://drive.google.com/thumbnail?id=${file.id}&sz=w1200`,
  }));
};

export const approvePendingPhoto = async (fileId) => {
  ensureConfigured();
  if (!PENDING_FOLDER_ID) {
    throw new Error('GUEST_PHOTOS_PENDING_FOLDER_ID is not configured.');
  }

  const drive = getDrive();
  const response = await drive.files.update({
    fileId,
    addParents: GUEST_PHOTOS_FOLDER_ID,
    removeParents: PENDING_FOLDER_ID,
    fields: 'id,name,createdTime,mimeType,size',
  });

  return response.data;
};

export const rejectPendingPhoto = async (fileId) => {
  if (!PENDING_FOLDER_ID) {
    throw new Error('GUEST_PHOTOS_PENDING_FOLDER_ID is not configured.');
  }

  const drive = getDrive();
  await drive.files.delete({ fileId });
};
