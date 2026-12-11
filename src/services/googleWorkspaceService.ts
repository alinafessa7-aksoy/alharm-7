import { clearWorkspaceAccessToken } from '../lib/workspaceAuth';

export const SCHOOL_DRIVE_FOLDER_NAME = 'نتائج مدرسة الحرم المكي';

export class WorkspaceAuthExpiredError extends Error {
  constructor(message = 'انتهت صلاحية جلسة Google Workspace. يرجى إعادة الربط بحساب Google.') {
    super(message);
    this.name = 'WorkspaceAuthExpiredError';
  }
}

export interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  size?: string;
  webViewLink?: string;
}

export interface ClassroomCourse {
  id: string;
  name: string;
  section?: string;
  descriptionHeading?: string;
  room?: string;
  courseState?: 'ACTIVE' | 'ARCHIVED' | 'PROVISIONED' | 'DECLINED' | 'SUSPENDED';
  alternateLink?: string;
}

export interface ClassroomStudent {
  courseId: string;
  userId: string;
  profile?: {
    id?: string;
    name?: {
      fullName?: string;
      givenName?: string;
      familyName?: string;
    };
    emailAddress?: string;
    photoUrl?: string;
  };
}

export interface ClassroomCourseWork {
  id: string;
  courseId: string;
  title: string;
  description?: string;
  state?: string;
  maxPoints?: number;
  alternateLink?: string;
  creationTime?: string;
}

async function workspaceJsonFetch<T>(
  url: string,
  accessToken: string,
  init: RequestInit = {},
): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${accessToken}`);
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, { ...init, headers });
  if (res.status === 401) {
    clearWorkspaceAccessToken();
    throw new WorkspaceAuthExpiredError();
  }

  const text = await res.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
  }

  if (!res.ok) {
    const apiErr = (parsed as { error?: { message?: string } })?.error?.message;
    if (res.status === 403 && apiErr && apiErr.toLowerCase().includes('insufficient')) {
      clearWorkspaceAccessToken();
      throw new WorkspaceAuthExpiredError(
        'الصلاحيات الحالية غير كافية. يرجى الضغط على "تسجيل الدخول بحساب Google" ومنح صلاحيات Drive و Classroom.',
      );
    }
    throw new Error(apiErr || `فشل طلب Google Workspace (رمز ${res.status}).`);
  }

  return (parsed ?? {}) as T;
}

/* ============================================================================
 * Google Drive API v3
 * ========================================================================== */

function escapeDriveQueryValue(val: string): string {
  return val.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

export async function findOrCreateSchoolDriveFolder(accessToken: string): Promise<string> {
  const q = `name = '${escapeDriveQueryValue(SCHOOL_DRIVE_FOLDER_NAME)}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
  const searchParams = new URLSearchParams({
    q,
    fields: 'files(id,name)',
    pageSize: '5',
  });
  const searchRes = await workspaceJsonFetch<{ files?: DriveFileItem[] }>(
    `https://www.googleapis.com/drive/v3/files?${searchParams.toString()}`,
    accessToken,
  );
  if (searchRes.files && searchRes.files.length > 0) {
    return searchRes.files[0].id;
  }

  const created = await workspaceJsonFetch<DriveFileItem>(
    'https://www.googleapis.com/drive/v3/files?fields=id,name',
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        name: SCHOOL_DRIVE_FOLDER_NAME,
        mimeType: 'application/vnd.google-apps.folder',
      }),
    },
  );
  return created.id;
}

export async function listDriveFiles(
  accessToken: string,
  searchTerm = '',
  onlySchoolFolder = false,
): Promise<{ files: DriveFileItem[]; folderId: string | null }> {
  let folderId: string | null = null;
  if (onlySchoolFolder) {
    const folderQ = `name = '${escapeDriveQueryValue(SCHOOL_DRIVE_FOLDER_NAME)}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
    const fRes = await workspaceJsonFetch<{ files?: DriveFileItem[] }>(
      `https://www.googleapis.com/drive/v3/files?${new URLSearchParams({
        q: folderQ,
        fields: 'files(id)',
        pageSize: '1',
      }).toString()}`,
      accessToken,
    );
    folderId = fRes.files?.[0]?.id || null;
    if (!folderId) {
      return { files: [], folderId: null };
    }
  }

  const clauses = [
    'trashed = false',
    "mimeType != 'application/vnd.google-apps.folder'",
  ];
  if (folderId) {
    clauses.push(`'${escapeDriveQueryValue(folderId)}' in parents`);
  }
  const cleanSearch = searchTerm.trim();
  if (cleanSearch) {
    clauses.push(`name contains '${escapeDriveQueryValue(cleanSearch)}'`);
  }

  const params = new URLSearchParams({
    q: clauses.join(' and '),
    orderBy: 'modifiedTime desc',
    pageSize: '25',
    fields: 'files(id,name,mimeType,modifiedTime,size,webViewLink)',
  });

  const res = await workspaceJsonFetch<{ files?: DriveFileItem[] }>(
    `https://www.googleapis.com/drive/v3/files?${params.toString()}`,
    accessToken,
  );
  return { files: res.files || [], folderId };
}

export async function uploadFileToDrive(
  accessToken: string,
  options: {
    name: string;
    content: Blob | string;
    mimeType: string;
    folderId?: string;
  },
): Promise<DriveFileItem> {
  const boundary = `haram_boundary_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const metadata: Record<string, unknown> = {
    name: options.name,
    mimeType: options.mimeType,
  };
  if (options.folderId) {
    metadata.parents = [options.folderId];
  }

  const contentBlob =
    options.content instanceof Blob
      ? options.content
      : new Blob([options.content], { type: options.mimeType });

  const bodyBlob = new Blob(
    [
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n`,
      JSON.stringify(metadata),
      `\r\n--${boundary}\r\nContent-Type: ${options.mimeType}\r\n\r\n`,
      contentBlob,
      `\r\n--${boundary}--`,
    ],
    { type: `multipart/related; boundary=${boundary}` },
  );

  const res = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,modifiedTime,size,webViewLink',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body: bodyBlob,
    },
  );

  if (res.status === 401) {
    clearWorkspaceAccessToken();
    throw new WorkspaceAuthExpiredError();
  }
  const data = (await res.json()) as DriveFileItem & { error?: { message?: string } };
  if (!res.ok) {
    throw new Error(data.error?.message || 'تعذر رفع الملف إلى Google Drive.');
  }
  return data;
}

export async function updateDriveFileContent(
  accessToken: string,
  fileId: string,
  options: { content: Blob | string; mimeType: string },
): Promise<DriveFileItem> {
  const bodyBlob =
    options.content instanceof Blob
      ? options.content
      : new Blob([options.content], { type: options.mimeType });

  const res = await fetch(
    `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(
      fileId,
    )}?uploadType=media&fields=id,name,mimeType,modifiedTime,size,webViewLink`,
    {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': options.mimeType,
      },
      body: bodyBlob,
    },
  );

  if (res.status === 401) {
    clearWorkspaceAccessToken();
    throw new WorkspaceAuthExpiredError();
  }
  const data = (await res.json()) as DriveFileItem & { error?: { message?: string } };
  if (!res.ok) {
    throw new Error(data.error?.message || 'تعذر تحديث الملف على Google Drive.');
  }
  return data;
}

export async function downloadDriveFileText(accessToken: string, fileId: string): Promise<string> {
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  );
  if (res.status === 401) {
    clearWorkspaceAccessToken();
    throw new WorkspaceAuthExpiredError();
  }
  if (!res.ok) {
    throw new Error('تعذر قراءة محتوى الملف من Google Drive.');
  }
  return res.text();
}

export async function trashDriveFile(accessToken: string, fileId: string): Promise<void> {
  await workspaceJsonFetch<DriveFileItem>(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`,
    accessToken,
    {
      method: 'PATCH',
      body: JSON.stringify({ trashed: true }),
    },
  );
}

/* ============================================================================
 * Google Classroom API v1
 * ========================================================================== */

export async function listClassroomCourses(accessToken: string): Promise<ClassroomCourse[]> {
  const res = await workspaceJsonFetch<{ courses?: ClassroomCourse[] }>(
    'https://classroom.googleapis.com/v1/courses?pageSize=30',
    accessToken,
  );
  return res.courses || [];
}

export async function createClassroomCourse(
  accessToken: string,
  input: { name: string; section?: string; descriptionHeading?: string },
): Promise<ClassroomCourse> {
  return workspaceJsonFetch<ClassroomCourse>(
    'https://classroom.googleapis.com/v1/courses',
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        name: input.name.trim(),
        section: input.section?.trim() || undefined,
        descriptionHeading: input.descriptionHeading?.trim() || undefined,
        ownerId: 'me',
        courseState: 'ACTIVE',
      }),
    },
  );
}

export async function listCourseStudents(
  accessToken: string,
  courseId: string,
): Promise<ClassroomStudent[]> {
  const res = await workspaceJsonFetch<{ students?: ClassroomStudent[] }>(
    `https://classroom.googleapis.com/v1/courses/${encodeURIComponent(
      courseId,
    )}/students?pageSize=100`,
    accessToken,
  );
  return res.students || [];
}

export async function listCourseWork(
  accessToken: string,
  courseId: string,
): Promise<ClassroomCourseWork[]> {
  const res = await workspaceJsonFetch<{ courseWork?: ClassroomCourseWork[] }>(
    `https://classroom.googleapis.com/v1/courses/${encodeURIComponent(
      courseId,
    )}/courseWork?pageSize=30`,
    accessToken,
  );
  return res.courseWork || [];
}

export async function createCourseAnnouncement(
  accessToken: string,
  courseId: string,
  text: string,
): Promise<{ id: string }> {
  return workspaceJsonFetch<{ id: string }>(
    `https://classroom.googleapis.com/v1/courses/${encodeURIComponent(courseId)}/announcements`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        text: text.trim(),
        state: 'PUBLISHED',
      }),
    },
  );
}

export async function createCourseWorkItem(
  accessToken: string,
  courseId: string,
  input: { title: string; description?: string; maxPoints?: number },
): Promise<ClassroomCourseWork> {
  return workspaceJsonFetch<ClassroomCourseWork>(
    `https://classroom.googleapis.com/v1/courses/${encodeURIComponent(courseId)}/courseWork`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        title: input.title.trim(),
        description: input.description?.trim() || undefined,
        workType: 'ASSIGNMENT',
        state: 'PUBLISHED',
        maxPoints: typeof input.maxPoints === 'number' && input.maxPoints > 0 ? input.maxPoints : 50,
      }),
    },
  );
}
