import type { AppData } from '../types';
import { isValidAppData } from '../storage/db';

const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
const BACKUP_FOLDER_NAME = 'Tablo_Tournament_Backups';
const MAX_BACKUPS = 10;

export interface DriveBackupFile {
  id: string;
  name: string;
  createdTime: string;
  size?: string;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            callback: (response: {
              access_token?: string;
              error?: string;
              error_description?: string;
            }) => void;
          }) => {
            requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
          };
          revoke?: (token: string, done?: () => void) => void;
        };
      };
    };
  }
}

// In-memory only token storage (never saved to localStorage)
let memoryAccessToken: string | null = null;

export function getMemoryAccessToken(): string | null {
  return memoryAccessToken;
}

export function clearMemoryAccessToken(): void {
  const token = memoryAccessToken;
  memoryAccessToken = null;
  if (token && window.google?.accounts?.oauth2?.revoke) {
    try {
      window.google.accounts.oauth2.revoke(token);
    } catch {
      // ignore revoke error
    }
  }
}

export function requestDriveAccessToken(clientId: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const trimmed = clientId.trim();
    if (!trimmed) {
      reject(new Error('Введіть Client ID проєкту Google Cloud у полі вище.'));
      return;
    }

    const oauth2 = window.google?.accounts?.oauth2;
    if (!oauth2) {
      reject(
        new Error(
          'Бібліотека Google Identity Services ще не завантажилась або відсутнє підключення до інтернету.'
        )
      );
      return;
    }

    try {
      const client = oauth2.initTokenClient({
        client_id: trimmed,
        scope: DRIVE_SCOPE,
        callback: (response) => {
          if (response.error) {
            reject(
              new Error(
                response.error_description ||
                  `Помилка авторизації Google (${response.error}).`
              )
            );
            return;
          }
          if (!response.access_token) {
            reject(new Error('Не вдалося отримати токен доступу Google Диску.'));
            return;
          }
          memoryAccessToken = response.access_token;
          resolve(response.access_token);
        },
      });
      client.requestAccessToken({ prompt: memoryAccessToken ? '' : 'consent' });
    } catch (err) {
      reject(
        err instanceof Error
          ? err
          : new Error('Не вдалося ініціалізувати Google OAuth.')
      );
    }
  });
}

async function driveFetch(
  url: string,
  token: string,
  init: RequestInit = {}
): Promise<Response> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(init.headers || {}),
    },
  });
  if (res.status === 401) {
    memoryAccessToken = null;
    throw new Error('Термін дії сесії Google Диску минув. Авторизуйтесь повторно.');
  }
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Помилка Google Drive API (${res.status}): ${text.slice(0, 140)}`);
  }
  return res;
}

async function getOrCreateBackupFolder(token: string): Promise<string> {
  const query = encodeURIComponent(
    `name='${BACKUP_FOLDER_NAME}' and mimeType='application/vnd.google-apps.folder' and trashed=false`
  );
  const res = await driveFetch(
    `https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name)&spaces=drive`,
    token
  );
  const data = (await res.json()) as { files?: Array<{ id: string; name: string }> };
  if (data.files && data.files.length > 0) {
    return data.files[0].id;
  }

  const createRes = await driveFetch(
    'https://www.googleapis.com/drive/v3/files',
    token,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: BACKUP_FOLDER_NAME,
        mimeType: 'application/vnd.google-apps.folder',
      }),
    }
  );
  const created = (await createRes.json()) as { id: string };
  return created.id;
}

export async function listDriveBackups(token: string): Promise<DriveBackupFile[]> {
  const folderId = await getOrCreateBackupFolder(token);
  const query = encodeURIComponent(
    `'${folderId}' in parents and mimeType='application/json' and trashed=false`
  );
  const res = await driveFetch(
    `https://www.googleapis.com/drive/v3/files?q=${query}&orderBy=createdTime desc&pageSize=20&fields=files(id,name,createdTime,size)`,
    token
  );
  const data = (await res.json()) as { files?: DriveBackupFile[] };
  return (data.files ?? []).slice(0, MAX_BACKUPS);
}

export async function uploadDriveBackup(
  token: string,
  appData: AppData
): Promise<DriveBackupFile[]> {
  const folderId = await getOrCreateBackupFolder(token);

  const now = new Date();
  const stamp = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-') +
    '_' +
    [
      String(now.getHours()).padStart(2, '0'),
      String(now.getMinutes()).padStart(2, '0'),
      String(now.getSeconds()).padStart(2, '0'),
    ].join('-');

  const fileName = `tablo_backup_${stamp}.json`;
  const metadata = {
    name: fileName,
    parents: [folderId],
    mimeType: 'application/json',
  };

  const boundary = 'tablo_drive_boundary_' + Date.now().toString(36);
  const body =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: application/json\r\n\r\n` +
    `${JSON.stringify(appData, null, 2)}\r\n` +
    `--${boundary}--`;

  await driveFetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart',
    token,
    {
      method: 'POST',
      headers: {
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body,
    }
  );

  // Enforce retention of last 10 backups
  const query = encodeURIComponent(
    `'${folderId}' in parents and mimeType='application/json' and trashed=false`
  );
  const listRes = await driveFetch(
    `https://www.googleapis.com/drive/v3/files?q=${query}&orderBy=createdTime desc&pageSize=30&fields=files(id,name,createdTime,size)`,
    token
  );
  const listData = (await listRes.json()) as { files?: DriveBackupFile[] };
  const allFiles = listData.files ?? [];
  if (allFiles.length > MAX_BACKUPS) {
    const toDelete = allFiles.slice(MAX_BACKUPS);
    for (const old of toDelete) {
      await driveFetch(
        `https://www.googleapis.com/drive/v3/files/${old.id}`,
        token,
        { method: 'DELETE' }
      ).catch(() => {});
    }
  }

  return allFiles.slice(0, MAX_BACKUPS);
}

export async function downloadDriveBackup(
  token: string,
  fileId: string
): Promise<AppData> {
  const res = await driveFetch(
    `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`,
    token
  );
  const parsed: unknown = await res.json();
  if (!isValidAppData(parsed)) {
    throw new Error('Обраний файл резервної копії має некоректний формат.');
  }
  return parsed;
}
