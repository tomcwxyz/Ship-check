import { generateKeyPairSync, verify } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { createGitHubAppJwt, githubAppConfig, mintRepositoryToken } from "./githubApp";

const keys = generateKeyPairSync("rsa", { modulusLength: 2048 });
const config = { appId: "42", privateKey: keys.privateKey.export({ type: "pkcs8", format: "pem" }).toString() };
const grant = { installationId: 17, repositoryId: 31 };
const credential = () => ({
  token: "ghs_test_token_123456789",
  expires_at: new Date(Date.now() + 3600_000).toISOString(),
  permissions: { contents: "read", metadata: "read" },
  repositories: [{ id: 31 }]
});

describe("private GitHub credentials", () => {
  it("signs a short-lived app JWT and normalises escaped PEM newlines", () => {
    expect(githubAppConfig({ SHIP_CHECK_GITHUB_APP_ID: "42", SHIP_CHECK_GITHUB_APP_PRIVATE_KEY: config.privateKey.replace(/\n/g, "\\n") })?.privateKey.trim()).toBe(config.privateKey.trim());
    const [header, claims, signature] = createGitHubAppJwt(config, 1700000000000).split(".");
    expect(JSON.parse(Buffer.from(claims!, "base64url").toString())).toEqual({ iss: "42", iat: 1699999940, exp: 1700000540 });
    expect(verify("RSA-SHA256", Buffer.from(header + "." + claims), keys.publicKey, Buffer.from(signature!, "base64url"))).toBe(true);
  });
  it("requests only the authorised repository and read permissions", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(Response.json(credential()));
    const result = await mintRepositoryToken(config, grant, fetcher);
    expect(result.token).toBe(credential().token);
    const [url, options] = fetcher.mock.calls[0]!;
    expect(url).toBe("https://api.github.com/app/installations/17/access_tokens");
    expect(JSON.parse(String(options?.body))).toEqual({ repository_ids: [31], permissions: { contents: "read", metadata: "read" } });
    expect(options?.redirect).toBe("error");
  });
  it("accepts GitHub stateless installation tokens containing JWT separators", async () => {
    const token = "ghs_42_"+"a".repeat(200)+"."+"b".repeat(1200)+"."+"c".repeat(350);
    const fetcher=vi.fn<typeof fetch>().mockResolvedValue(Response.json({...credential(),token}));
    expect((await mintRepositoryToken(config,grant,fetcher)).token).toBe(token);
  });
  it.each([
    { token: "ghs_bad\r\nheader" },
    { repositories: [{ id: 32 }] },
    { repositories: [{ id: 31 }, { id: 32 }] },
    { permissions: { contents: "write" } },
    { permissions: { contents: "read", issues: "read" } },
    { expires_at: "2000-01-01T00:00:00Z" }
  ])("rejects an unexpected scope or expired token", async (override) => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ ...credential(), ...override }));
    await expect(mintRepositoryToken(config, grant, fetcher)).rejects.toThrow("unexpected repository credential scope");
  });
  it("does not fetch for invalid IDs or reveal upstream errors", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response("secret upstream detail", { status: 403 }));
    await expect(mintRepositoryToken(config, { ...grant, repositoryId: 0 }, fetcher)).rejects.toThrow("Invalid GitHub repository grant");
    expect(fetcher).not.toHaveBeenCalled();
    await expect(mintRepositoryToken(config, grant, fetcher)).rejects.toThrow("GitHub repository access could not be authorised.");
  });
});
