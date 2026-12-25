export type DemoSubmission = {
  createdAt: string;
  [field: string]: string;
};

const STORAGE_PREFIX = 'lettea-demo-';

export function saveDemoSubmission(collection: 'contact' | 'admissions', submission: DemoSubmission) {
  if (typeof window === 'undefined') {
    throw new Error('Demo submissions can only be saved in a browser.');
  }

  const key = `${STORAGE_PREFIX}${collection}`;
  const saved = window.localStorage.getItem(key);
  const records: DemoSubmission[] = saved ? JSON.parse(saved) as DemoSubmission[] : [];

  if (!Array.isArray(records)) {
    throw new Error('Saved demo submissions are invalid. Clear this browser’s demo data and try again.');
  }

  window.localStorage.setItem(key, JSON.stringify([submission, ...records]));
}
