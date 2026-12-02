import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  session: vi.fn(),
  limited: vi.fn().mockResolvedValue(false),
  upload: vi.fn(),
  signed: vi.fn().mockReturnValue("https://res.cloudinary.com/signed"),
}));

vi.mock("@/lib/auth/server", () => ({ getServerAuthSession: mocks.session }));
vi.mock("@/lib/security/rate-limit", () => ({
  isRateLimited: mocks.limited,
  rateLimitPolicies: { mobilityDocumentUpload: { name: "documents", limit: 20, window: "1 h" } },
}));
vi.mock("@/lib/mobility/document-storage", () => ({
  uploadPrivateMobilityDocument: mocks.upload,
  getSignedMobilityDocumentUrl: mocks.signed,
}));

import { POST } from "@/app/api/mobility/documents/upload/route";
import { GET } from "@/app/api/mobility/documents/signed-url/route";

function uploadRequest(file: File) {
  const body = new FormData();
  body.append("file", file);
  body.append("scope", "driver");
  body.append("docType", "document_front");
  return new Request("http://localhost/api/mobility/documents/upload", {
    method: "POST",
    body,
  });
}

describe("documentos privados de movilidad", () => {
  afterEach(() => {
    vi.clearAllMocks();
    mocks.limited.mockResolvedValue(false);
  });

  it("rechaza MIME no permitido y archivos mayores de 5 MB", async () => {
    mocks.session.mockResolvedValue({ user: { uid: "driver-1" } });
    expect((await POST(uploadRequest(new File(["x"], "script.svg", { type: "image/svg+xml" })))).status).toBe(
      400,
    );
    expect(
      (await POST(uploadRequest(new File([new Uint8Array(5 * 1024 * 1024 + 1)], "large.pdf", { type: "application/pdf" })))).status,
    ).toBe(400);
  });

  it("bloquea path traversal", async () => {
    mocks.session.mockResolvedValue({ user: { uid: "driver-1" }, claims: {} });
    const response = await GET(
      new Request(
        "http://localhost/api/mobility/documents/signed-url?path=mobility-docs/drivers/driver-1/../secret&resourceType=raw&format=pdf",
      ),
    );
    expect(response.status).toBe(400);
  });

  it("permite al dueño y bloquea a otro usuario", async () => {
    mocks.session.mockResolvedValue({ user: { uid: "driver-1", roles: ["driver"] } });
    const ownResponse = await GET(
      new Request(
        "http://localhost/api/mobility/documents/signed-url?path=mobility-docs/drivers/driver-1/document_front-1&resourceType=image&format=jpg",
      ),
    );
    expect(ownResponse.status).toBe(200);

    mocks.session.mockResolvedValue({ user: { uid: "driver-2", roles: ["driver"] } });
    const foreignResponse = await GET(
      new Request(
        "http://localhost/api/mobility/documents/signed-url?path=mobility-docs/drivers/driver-1/document_front-1&resourceType=image&format=jpg",
      ),
    );
    expect(foreignResponse.status).toBe(403);
  });
});
