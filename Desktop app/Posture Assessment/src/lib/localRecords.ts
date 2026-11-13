// Offline validation-record store (Tauri desktop, local SQLite).
//
// The desktop application persists the minimal anonymous validation record in
// the local database `sqlite:posture-assessment.db` — the same file used by
// local authentication. Nothing is sent to the cloud.
//
// PRIVACY: only Study Case ID, Assessment Type, Physiotherapist Response,
// Physiotherapist Comments and timestamps are stored. No photographs, image
// paths, blobs, base64, landmarks, measurements, PDFs, filenames, patient
// names or initials ever reach this table.

import { isDesktopRuntime } from "./localAuth";

export const DB_URL = "sqlite:posture-assessment.db";

export const LOCAL_SAVE_MESSAGE = "Validation record saved locally.";

export const CREATE_ASSESSMENT_RECORDS = `CREATE TABLE IF NOT EXISTS assessment_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  study_case_id TEXT NOT NULL,
  assessment_type TEXT NOT NULL,
  physiotherapist_response TEXT NOT NULL,
  physiotherapist_comments TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(study_case_id, assessment_type)
)`;

/** True when validation records must be read from / written to local SQLite. */
export function useLocalRecordStore(): boolean {
  return isDesktopRuntime();
}

export type LocalRow = {
  id: number;
  study_case_id: string;
  assessment_type: string;
  physiotherapist_response: string;
  physiotherapist_comments: string | null;
  created_at: string;
  updated_at: string;
};

type Db = {
  execute: (sql: string, values?: unknown[]) => Promise<unknown>;
  select: <T>(sql: string, values?: unknown[]) => Promise<T>;
};

let dbPromise: Promise<Db> | null = null;

async function db(): Promise<Db> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const { default: Database } = await import("@tauri-apps/plugin-sql");
      const instance = (await Database.load(DB_URL)) as unknown as Db;
      await instance.execute(CREATE_ASSESSMENT_RECORDS);
      return instance;
    })().catch((error) => {
      dbPromise = null;
      throw error;
    });
  }
  return dbPromise;
}

/** Insert or update the single record for a Study Case ID + assessment type. */
export async function upsertLocalRecord(input: {
  studyCaseId: string;
  assessmentType: string;
  response: string;
  comments: string;
}): Promise<LocalRow> {
  const instance = await db();
  await instance.execute(
    `INSERT INTO assessment_records
       (study_case_id, assessment_type, physiotherapist_response, physiotherapist_comments, created_at, updated_at)
     VALUES ($1, $2, $3, $4, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
     ON CONFLICT(study_case_id, assessment_type) DO UPDATE SET
       physiotherapist_response = excluded.physiotherapist_response,
       physiotherapist_comments = excluded.physiotherapist_comments,
       updated_at = CURRENT_TIMESTAMP`,
    [input.studyCaseId, input.assessmentType, input.response, input.comments ?? ""],
  );
  const rows = await instance.select<LocalRow[]>(
    `SELECT id, study_case_id, assessment_type, physiotherapist_response,
            physiotherapist_comments, created_at, updated_at
       FROM assessment_records
      WHERE study_case_id = $1 AND assessment_type = $2`,
    [input.studyCaseId, input.assessmentType],
  );
  const row = rows[0];
  if (!row) throw new Error("Local validation record could not be saved.");
  return row;
}

export async function listLocalRecords(): Promise<LocalRow[]> {
  const instance = await db();
  return instance.select<LocalRow[]>(
    `SELECT id, study_case_id, assessment_type, physiotherapist_response,
            physiotherapist_comments, created_at, updated_at
       FROM assessment_records
      ORDER BY datetime(updated_at) DESC, id DESC`,
  );
}

export async function loadLocalRecord(
  studyCaseId: string,
  assessmentType: string,
): Promise<LocalRow | null> {
  const instance = await db();
  const rows = await instance.select<LocalRow[]>(
    `SELECT id, study_case_id, assessment_type, physiotherapist_response,
            physiotherapist_comments, created_at, updated_at
       FROM assessment_records
      WHERE study_case_id = $1 AND assessment_type = $2`,
    [studyCaseId, assessmentType],
  );
  return rows[0] ?? null;
}

export async function deleteLocalRecord(id: string): Promise<void> {
  const instance = await db();
  await instance.execute("DELETE FROM assessment_records WHERE id = $1", [
    Number(id),
  ]);
}
