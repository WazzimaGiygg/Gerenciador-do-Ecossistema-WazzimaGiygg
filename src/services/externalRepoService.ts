import { getApp } from 'firebase/app';
import {
  collection,
  deleteDoc,
  doc,
  Firestore,
  getDocs,
  getFirestore,
  limit,
  query,
} from 'firebase/firestore';
import { ExternalRepoDatabaseConfig } from '../config/externalRepos';
import { computeFirestoreDocBytes, computeJsonBytes } from '../utils/firebaseTelemetry';

const dbInstanceCache = new Map<string, Firestore>();

export function getFirestoreInstanceForDatabase(databaseId: string): Firestore {
  const key = databaseId || '(default)';
  const existing = dbInstanceCache.get(key);
  if (existing) return existing;

  const app = getApp();
  const instance = key === '(default)' ? getFirestore(app) : getFirestore(app, key);
  dbInstanceCache.set(key, instance);
  return instance;
}

export interface ExternalScannedDoc {
  key: string;
  collection: string;
  id: string;
  label: string;
  sizeBytes: number;
  payloadBytes: number;
  rawObject: Record<string, unknown>;
}

export interface ExternalCollectionStatus {
  collection: string;
  status: 'ok' | 'restricted' | 'error';
  docCount: number;
  totalBytes: number;
  maxDocBytes: number;
  errorMessage?: string;
}

export interface RepositoryScanResult {
  repoId: string;
  databaseId: string;
  scannedAt: string;
  collections: ExternalCollectionStatus[];
  docs: ExternalScannedDoc[];
  totalBytes: number;
  totalReads: number;
}

export interface GitHubJsonFileEntry {
  path: string;
  name: string;
  sizeBytes: number;
  rawUrl: string;
}

function serializeFirestoreDoc(raw: Record<string, unknown>): Record<string, unknown> {
  const convert = (val: unknown): unknown => {
    if (val && typeof val === 'object' && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
      return (val as { toDate: () => Date }).toDate().toISOString();
    }
    if (Array.isArray(val)) return val.map(convert);
    if (val && typeof val === 'object') {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
        out[k] = convert(v);
      }
      return out;
    }
    return val;
  };
  return convert(raw) as Record<string, unknown>;
}

function deriveDocLabel(id: string, data: Record<string, unknown>): string {
  const candidates = [data.title, data.titulo, data.name, data.fileName, data.slug, data.email, data.updateCode];
  for (const c of candidates) {
    if (typeof c === 'string' && c.trim().length > 0) {
      return `${c.trim().slice(0, 60)} (${id})`;
    }
  }
  return id;
}

export async function scanSingleCollection(
  databaseId: string,
  collectionName: string,
  maxDocs = 40
): Promise<{ status: ExternalCollectionStatus; docs: ExternalScannedDoc[] }> {
  const targetDb = getFirestoreInstanceForDatabase(databaseId);
  try {
    const snap = await getDocs(query(collection(targetDb, collectionName), limit(maxDocs)));
    const docs: ExternalScannedDoc[] = [];
    let totalBytes = 0;
    let maxDocBytes = 0;

    for (const d of snap.docs) {
      const serialized = serializeFirestoreDoc({ id: d.id, ...d.data() });
      const sizeBytes = computeFirestoreDocBytes(collectionName, d.id, serialized);
      const payloadBytes = computeJsonBytes(serialized);
      totalBytes += sizeBytes;
      if (sizeBytes > maxDocBytes) maxDocBytes = sizeBytes;

      docs.push({
        key: `${collectionName}/${d.id}`,
        collection: collectionName,
        id: d.id,
        label: deriveDocLabel(d.id, serialized),
        sizeBytes,
        payloadBytes,
        rawObject: serialized,
      });
    }

    return {
      status: {
        collection: collectionName,
        status: 'ok',
        docCount: docs.length,
        totalBytes,
        maxDocBytes,
      },
      docs,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const isPerm = msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('insufficient');
    return {
      status: {
        collection: collectionName,
        status: isPerm ? 'restricted' : 'error',
        docCount: 0,
        totalBytes: 0,
        maxDocBytes: 0,
        errorMessage: isPerm ? 'Restrito pelas firestore.rules deste banco' : msg,
      },
      docs: [],
    };
  }
}

export async function scanRepositoryFirestore(
  repo: ExternalRepoDatabaseConfig,
  maxDocsPerCollection = 40
): Promise<RepositoryScanResult> {
  const results = await Promise.all(
    repo.collections.map((col) => scanSingleCollection(repo.firestoreDatabaseId, col, maxDocsPerCollection))
  );

  const collections: ExternalCollectionStatus[] = [];
  const docs: ExternalScannedDoc[] = [];
  let totalBytes = 0;
  let totalReads = 0;

  for (const res of results) {
    collections.push(res.status);
    docs.push(...res.docs);
    totalBytes += res.status.totalBytes;
    totalReads += res.status.docCount > 0 ? res.status.docCount : 1;
  }

  return {
    repoId: repo.id,
    databaseId: repo.firestoreDatabaseId,
    scannedAt: new Date().toISOString(),
    collections,
    docs,
    totalBytes,
    totalReads,
  };
}

export async function deleteExternalFirestoreDocument(
  databaseId: string,
  collectionName: string,
  docId: string
): Promise<void> {
  const targetDb = getFirestoreInstanceForDatabase(databaseId);
  await deleteDoc(doc(targetDb, collectionName, docId));
}

export async function fetchGitHubRepoJsonFiles(
  repoSlug: string,
  branch = 'main'
): Promise<GitHubJsonFileEntry[]> {
  const treeUrl = `https://api.github.com/repos/WazzimaGiygg/${encodeURIComponent(
    repoSlug
  )}/git/trees/${encodeURIComponent(branch)}?recursive=1`;

  const response = await fetch(treeUrl);
  if (!response.ok) {
    throw new Error(`GitHub API retornou HTTP ${response.status} para ${repoSlug}.`);
  }

  const payload = (await response.json()) as {
    tree?: { path?: string; type?: string; size?: number }[];
  };

  const entries = (payload.tree || [])
    .filter((item) => item.type === 'blob' && typeof item.path === 'string' && item.path.toLowerCase().endsWith('.json'))
    .map((item) => {
      const filePath = item.path as string;
      const parts = filePath.split('/');
      return {
        path: filePath,
        name: parts[parts.length - 1] || filePath,
        sizeBytes: typeof item.size === 'number' ? item.size : 0,
        rawUrl: `https://raw.githubusercontent.com/WazzimaGiygg/${encodeURIComponent(repoSlug)}/${encodeURIComponent(
          branch
        )}/${filePath}`,
      };
    });

  entries.sort((a, b) => b.sizeBytes - a.sizeBytes);
  return entries;
}

export async function fetchGitHubRawJson(rawUrl: string): Promise<Record<string, unknown>> {
  const res = await fetch(rawUrl);
  if (!res.ok) {
    throw new Error(`Erro ao carregar JSON (${res.status})`);
  }
  const parsed: unknown = await res.json();
  if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)) {
    return parsed as Record<string, unknown>;
  }
  return { items: parsed };
}
