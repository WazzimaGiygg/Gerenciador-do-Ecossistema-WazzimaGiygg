import { Timestamp } from 'firebase/firestore';

export type UpdateCategory = 'Sistema' | 'Conteúdo' | 'Correção' | 'Estrutura' | 'Outro';

export const UPDATE_CATEGORIES: UpdateCategory[] = [
  'Sistema',
  'Conteúdo',
  'Correção',
  'Estrutura',
  'Outro',
];

// Synchronized verbatim with firebase-blueprint.json
export const BLUEPRINT_LIMITS = {
  PROJECT_NAME_MIN: 1,
  PROJECT_NAME_MAX: 100,
  PROJECT_PREFIX_MIN: 1,
  PROJECT_PREFIX_MAX: 16,
  PROJECT_PREFIX_PATTERN: /^[A-Z0-9._-]+$/,
  PROJECT_DESC_MAX: 300,
  UPDATE_CODE_MIN: 2,
  UPDATE_CODE_MAX: 64,
  UPDATE_CODE_PATTERN: /^[A-Za-z0-9._-]+$/,
  UPDATE_DESC_MIN: 1,
  UPDATE_DESC_MAX: 1000,
  AUTHOR_NAME_MIN: 1,
  AUTHOR_NAME_MAX: 80,
  EMAIL_MIN: 5,
  EMAIL_MAX: 128,
  EMAIL_PATTERN: /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/,
  DOC_ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
} as const;

export interface ProjectRecord {
  id: string;
  name: string;
  prefix: string;
  description: string;
  published: boolean;
  sortOrder: number;
  createdBy: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface UpdateRecord {
  id: string;
  updateCode: string;
  projectId: string;
  projectName: string;
  description: string;
  category: UpdateCategory;
  published: boolean;
  authorId: string;
  authorName: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface AdminInviteRecord {
  id: string; // normalized lowercase email
  email: string;
  label: string;
  addedBy: string;
  createdAt: Timestamp | null;
}

export type ActiveNavSection = 'sheet' | 'projects' | 'import' | 'admins';
