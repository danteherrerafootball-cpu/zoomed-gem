import { createStore, del, get, set } from 'idb-keyval';
import type { AspectId, Box } from '../scan/types';

export interface CaptureItem {
  id: string;
  createdAt: number;
  aspect: AspectId;
  box: Box;
  hasComparison: boolean;
  fullBlob: Blob;
  cropBlob: Blob;
  thumbBlob: Blob;
}

const INDEX_KEY = 'zoomed:index:v1';
const ITEM_PREFIX = 'zoomed:item:';
const MAX_ITEMS = 200;

let storeInstance: ReturnType<typeof createStore> | null = null;

function getStore() {
  if (!storeInstance) {
    storeInstance = createStore('zoomed-gallery-db', 'captures');
  }
  return storeInstance;
}

export interface SaveCaptureResult {
  saved: boolean;
  prunedCount: number;
}

export async function saveCapture(item: CaptureItem): Promise<SaveCaptureResult> {
  try {
    const store = getStore();
    await set(ITEM_PREFIX + item.id, item, store);

    const existing = (await get<string[]>(INDEX_KEY, store)) ?? [];
    const nextIds = [item.id, ...existing.filter((id) => id !== item.id)];

    let prunedCount = 0;
    while (nextIds.length > MAX_ITEMS) {
      const oldestId = nextIds.pop();
      if (oldestId) {
        await del(ITEM_PREFIX + oldestId, store);
        prunedCount += 1;
      }
    }

    await set(INDEX_KEY, nextIds, store);
    return { saved: true, prunedCount };
  } catch {
    return { saved: false, prunedCount: 0 };
  }
}

export async function listCaptures(): Promise<CaptureItem[]> {
  try {
    const store = getStore();
    const ids = (await get<string[]>(INDEX_KEY, store)) ?? [];
    if (ids.length === 0) return [];

    const items = await Promise.all(
      ids.map((id) => get<CaptureItem>(ITEM_PREFIX + id, store))
    );
    return items
      .filter((item): item is CaptureItem => Boolean(item))
      .sort((a, b) => b.createdAt - a.createdAt);
  } catch {
    return [];
  }
}

export async function deleteCapture(id: string): Promise<boolean> {
  try {
    const store = getStore();
    await del(ITEM_PREFIX + id, store);
    const existing = (await get<string[]>(INDEX_KEY, store)) ?? [];
    const nextIds = existing.filter((x) => x !== id);
    await set(INDEX_KEY, nextIds, store);
    return true;
  } catch {
    return false;
  }
}
