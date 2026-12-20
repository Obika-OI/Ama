import { FIRESTORE_DATABASE_ID, firebaseConfig } from "../src/firebaseConfig";

function getFirestoreBaseUrl(): string {
  const projectId = String(firebaseConfig.projectId || "");
  if (!projectId) return "";
  return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(FIRESTORE_DATABASE_ID)}/documents`;
}

export function decodeFirestoreValue(val: any): any {
  if (!val || typeof val !== "object") return undefined;
  if ("nullValue" in val) return null;
  if ("stringValue" in val) return String(val.stringValue);
  if ("booleanValue" in val) return Boolean(val.booleanValue);
  if ("integerValue" in val) return Number(val.integerValue);
  if ("doubleValue" in val) return Number(val.doubleValue);
  if ("timestampValue" in val) return String(val.timestampValue);
  if ("arrayValue" in val) {
    const arr = val.arrayValue?.values;
    return Array.isArray(arr) ? arr.map(decodeFirestoreValue) : [];
  }
  if ("mapValue" in val) {
    const fields = val.mapValue?.fields || {};
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = decodeFirestoreValue(v);
    }
    return out;
  }
  return undefined;
}

export function encodeFirestoreValue(val: any): any {
  if (val === null || val === undefined) return { nullValue: null };
  if (val instanceof Date) return { timestampValue: val.toISOString() };
  if (typeof val === "string") return { stringValue: val };
  if (typeof val === "boolean") return { booleanValue: val };
  if (typeof val === "number") {
    if (!Number.isFinite(val)) return { nullValue: null };
    return Number.isSafeInteger(val) ? { integerValue: String(val) } : { doubleValue: val };
  }
  if (Array.isArray(val)) {
    return { arrayValue: { values: val.map(encodeFirestoreValue) } };
  }
  if (typeof val === "object") {
    const fields: Record<string, any> = {};
    for (const [k, v] of Object.entries(val)) {
      if (v !== undefined) {
        fields[k] = encodeFirestoreValue(v);
      }
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

export function decodeFirestoreFields(fields: Record<string, any> | undefined): Record<string, any> {
  const decoded: Record<string, any> = {};
  for (const [k, v] of Object.entries(fields || {})) {
    decoded[k] = decodeFirestoreValue(v);
  }
  return decoded;
}

export function encodeFirestoreFields(data: Record<string, any>): Record<string, any> {
  const fields: Record<string, any> = {};
  for (const [k, v] of Object.entries(data)) {
    if (v !== undefined) {
      fields[k] = encodeFirestoreValue(v);
    }
  }
  return fields;
}

export async function firestoreRestGetDoc(
  docPath: string,
  idToken: string,
  timeoutMs = 3800
): Promise<{ status: number; data: Record<string, any> | null }> {
  const baseUrl = getFirestoreBaseUrl();
  if (!baseUrl || !idToken || idToken.startsWith("adm.")) {
    return { status: 0, data: null };
  }

  const cleanPath = docPath.replace(/^\/+/, "");
  const url = `${baseUrl}/${cleanPath}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      method: "GET",
      headers: { Authorization: `Bearer ${idToken}` },
      signal: controller.signal,
    });
    if (res.status !== 200) {
      return { status: res.status, data: null };
    }
    const json = (await res.json()) as { fields?: Record<string, any> };
    const decoded: Record<string, any> = {};
    for (const [k, v] of Object.entries(json.fields || {})) {
      decoded[k] = decodeFirestoreValue(v);
    }
    return { status: 200, data: decoded };
  } catch {
    return { status: 0, data: null };
  } finally {
    clearTimeout(timer);
  }
}

export async function firestoreRestPatchDoc(
  docPath: string,
  fieldsData: Record<string, any>,
  idToken: string,
  updateMaskFields?: string[],
  timeoutMs = 3800
): Promise<boolean> {
  const baseUrl = getFirestoreBaseUrl();
  if (!baseUrl || !idToken || idToken.startsWith("adm.")) {
    return false;
  }

  const cleanPath = docPath.replace(/^\/+/, "");
  const params = new URLSearchParams();
  if (Array.isArray(updateMaskFields) && updateMaskFields.length > 0) {
    for (const f of updateMaskFields) {
      params.append("updateMask.fieldPaths", f);
    }
  }
  const qs = params.toString();
  const url = `${baseUrl}/${cleanPath}${qs ? `?${qs}` : ""}`;

  const fields: Record<string, any> = {};
  for (const [k, v] of Object.entries(fieldsData)) {
    if (v !== undefined) {
      fields[k] = encodeFirestoreValue(v);
    }
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${idToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ fields }),
      signal: controller.signal,
    });
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export async function firestoreRestDeleteDoc(
  docPath: string,
  idToken: string,
  timeoutMs = 3800
): Promise<boolean> {
  const baseUrl = getFirestoreBaseUrl();
  if (!baseUrl || !idToken || idToken.startsWith("adm.")) {
    return false;
  }

  const cleanPath = docPath.replace(/^\/+/, "");
  const url = `${baseUrl}/${cleanPath}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${idToken}` },
      signal: controller.signal,
    });
    return res.ok || res.status === 404;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export async function firestoreRestListPublicCollection(
  collectionName: string,
  limit = 100,
  timeoutMs = 4500,
  idToken?: string | null
): Promise<Record<string, any>[]> {
  const baseUrl = getFirestoreBaseUrl();
  const apiKey = String(firebaseConfig.apiKey || "").trim();
  if (!baseUrl || !apiKey) return [];

  let start = 0;
  let end = collectionName.length;
  while (start < end && collectionName.charCodeAt(start) === 47) start++;
  while (end > start && collectionName.charCodeAt(end - 1) === 47) end--;
  const cleanCollection = collectionName.slice(start, end);
  const url = `${baseUrl}/${encodeURIComponent(cleanCollection)}?pageSize=${Math.min(Math.max(limit, 1), 300)}&key=${encodeURIComponent(apiKey)}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const headers: Record<string, string> = {};
  if (idToken && !idToken.startsWith("adm.")) {
    headers.Authorization = `Bearer ${idToken}`;
  }

  try {
    const res = await fetch(url, { method: "GET", headers, signal: controller.signal });
    if (!res.ok) return [];
    const json = (await res.json()) as { documents?: Array<{ name?: string; fields?: Record<string, any> }> };
    if (!Array.isArray(json.documents)) return [];
    return json.documents.map((docItem) => {
      const decoded: Record<string, any> = {};
      for (const [k, v] of Object.entries(docItem.fields || {})) {
        decoded[k] = decodeFirestoreValue(v);
      }
      if (!decoded.id && docItem.name) {
        decoded.id = docItem.name.split("/").pop();
      }
      return decoded;
    });
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

export async function firestoreRestQueryPublicCollection(
  collectionName: string,
  filterField: string,
  filterValue: string | boolean,
  limit = 200,
  timeoutMs = 4500,
  idToken?: string | null
): Promise<Record<string, any>[]> {
  const baseUrl = getFirestoreBaseUrl();
  const apiKey = String(firebaseConfig.apiKey || "").trim();
  if (!baseUrl || !apiKey) return [];

  const url = `${baseUrl}:runQuery?key=${encodeURIComponent(apiKey)}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (idToken && !idToken.startsWith("adm.")) {
    headers.Authorization = `Bearer ${idToken}`;
  }

  const structuredQuery = {
    from: [{ collectionId: collectionName }],
    where: {
      fieldFilter: {
        field: { fieldPath: filterField },
        op: "EQUAL",
        value: typeof filterValue === "boolean" ? { booleanValue: filterValue } : { stringValue: filterValue },
      },
    },
    limit: Math.min(Math.max(limit, 1), 300),
  };

  try {
    const res = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify({ structuredQuery }),
      signal: controller.signal,
    });
    if (!res.ok) return [];
    const rows = (await res.json()) as Array<{ document?: { name?: string; fields?: Record<string, any> } }>;
    if (!Array.isArray(rows)) return [];
    const items: Record<string, any>[] = [];
    for (const row of rows) {
      if (!row.document?.fields) continue;
      const decoded: Record<string, any> = {};
      for (const [k, v] of Object.entries(row.document.fields)) {
        decoded[k] = decodeFirestoreValue(v);
      }
      if (!decoded.id && row.document.name) {
        decoded.id = row.document.name.split("/").pop();
      }
      items.push(decoded);
    }
    return items;
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

export async function verifyVillageMembershipViaFirestore(
  villageToken: string,
  uid: string,
  idToken: string
): Promise<{
  allowed: boolean;
  notFound?: boolean;
  doc?: Record<string, any> | null;
  reason?: string;
}> {
  const { status, data } = await firestoreRestGetDoc(`villages/${encodeURIComponent(villageToken)}`, idToken);
  if (status === 200 && data) {
    const ownerId = typeof data.ownerId === "string" ? data.ownerId : "";
    const memberUids = Array.isArray(data.memberUids) ? data.memberUids.map(String) : [];
    const familyUids = Array.isArray(data.familyUids) ? data.familyUids.map(String) : [];
    if (ownerId === uid || memberUids.includes(uid) || familyUids.includes(uid)) {
      return { allowed: true, doc: data };
    }
    return { allowed: false, doc: null, reason: "You are not an authorized member of this Care Village." };
  }
  if (status === 403) {
    return { allowed: false, reason: "Care Village access denied." };
  }
  if (status === 404) {
    return { allowed: false, notFound: true, reason: "Care Village record not found." };
  }
  return { allowed: false, reason: "Unable to verify Care Village membership right now." };
}

