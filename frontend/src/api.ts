export class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly detail: unknown) {
    super(message);
  }
}

export async function api<T>(path: string, options?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, options);
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new Error("Could not reach the local PathoDesk API. Check that the backend is running.");
  }
  const data = await response.json().catch(() => null);
  if (!response.ok || data === null) {
    if (typeof data?.detail === "string") throw new ApiError(data.detail, response.status, data.detail);
    if (Array.isArray(data?.detail)) {
      throw new Error(data.detail.map((issue: { loc: (string | number)[]; msg: string }) => {
        const field = issue.loc.at(-1);
        const labels: Record<string, string> = {
          given_names: "First name", family_name: "Last name", first_name: "First name", last_name: "Last name",
          middle_names: "Middle names", reporting_pathologist: "Reporting pathologist",
          birth_date: "Date of birth", administrative_gender: "Sex",
          accession_number: "Accession number", requesting_service: "Requesting service", specimen_type: "Specimen type",
          requesting_physician: "Requesting physician", date_received: "Date received", fixative_preservation: "Fixative / preservation",
          anatomical_source: "Anatomical source", specimen_name: "Specimen name", collection_date: "Collection date",
          identifier: "Specimen identifier", value: "Patient identifier",
        };
        const message = issue.msg.replace(/^Value error, /, "")
          .replace("String should have at least 1 character", "Enter a value");
        return field && field !== "body" ? `${labels[field] ?? String(field).replaceAll("_", " ")}: ${message}` : message;
      }).join("\n"));
    }
    throw new ApiError("The local API could not complete this request. Check that the backend is running and try again.",
      response.status, data?.detail);
  }
  return data as T;
}

export function post<T>(path: string, body: unknown, signal?: AbortSignal): Promise<T> {
  return api<T>(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
}

export function put<T>(path: string, body: unknown): Promise<T> {
  return api<T>(path, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
}

export const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : "The request failed.";
