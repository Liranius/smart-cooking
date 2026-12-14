import { localDate } from "@/lib/local-date";
import { db } from "./client";

/**
 * Export the full SQLite database as a downloadable blob.
 */
export async function exportDatabase(): Promise<Blob> {
  const data = await db.exportDb();
  return new Blob([data as unknown as BlobPart], { type: "application/x-sqlite3" });
}

/**
 * Trigger a browser download for the database file.
 */
export async function downloadDatabase(): Promise<void> {
  const blob = await exportDatabase();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `smart-cooking-${localDate()}.sqlite`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Import a database from a file, replacing the current database.
 * Returns true if successful.
 */
export async function importDatabase(file: File): Promise<boolean> {
  try {
    const buffer = await file.arrayBuffer();
    const data = new Uint8Array(buffer);
    await db.importDb(data);
    return true;
  } catch (err) {
    console.error("Database import failed:", err);
    return false;
  }
}
