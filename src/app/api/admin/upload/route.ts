import { randomBytes } from "crypto";
import { mkdir, writeFile } from "fs/promises";
import path from "path";
import { NextResponse } from "next/server";
import { put } from "@vercel/blob";
import { getAdminSession } from "@/lib/auth";

const MAX_BYTES = 4.5 * 1024 * 1024; // ~4.5MB (under common serverless body limits)
const ALLOWED = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
]);

function extFor(type: string, fallbackName: string) {
  if (type === "image/png") return "png";
  if (type === "image/webp") return "webp";
  if (type === "image/gif") return "gif";
  if (type === "image/jpeg" || type === "image/jpg") return "jpg";
  const fromName = fallbackName.split(".").pop()?.toLowerCase();
  if (fromName && ["png", "jpg", "jpeg", "webp", "gif"].includes(fromName)) {
    return fromName === "jpeg" ? "jpg" : fromName;
  }
  return "png";
}

export async function POST(request: Request) {
  const admin = await getAdminSession();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Invalid upload body" }, { status: 400 });
  }

  const file = form.get("file");
  if (!file || !(file instanceof File)) {
    return NextResponse.json({ error: "Choose an image file" }, { status: 400 });
  }

  if (!ALLOWED.has(file.type)) {
    return NextResponse.json(
      { error: "Use a PNG, JPG, WEBP, or GIF image" },
      { status: 400 },
    );
  }

  if (file.size <= 0 || file.size > MAX_BYTES) {
    return NextResponse.json(
      { error: "Image must be under 4.5 MB" },
      { status: 400 },
    );
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  const ext = extFor(file.type, file.name || "upload.png");
  const key = `uploads/${randomBytes(8).toString("hex")}.${ext}`;

  try {
    const blobToken = process.env.BLOB_READ_WRITE_TOKEN;
    const canUseBlob =
      Boolean(blobToken) ||
      Boolean(process.env.BLOB_STORE_ID && process.env.VERCEL_OIDC_TOKEN);

    if (canUseBlob) {
      const blob = await put(key, bytes, {
        access: "public",
        contentType: file.type,
        ...(blobToken ? { token: blobToken } : {}),
        addRandomSuffix: false,
      });
      return NextResponse.json({ ok: true, url: blob.url });
    }

    if (process.env.VERCEL) {
      return NextResponse.json(
        {
          error:
            "Upload failed. Add a Vercel Blob store (BLOB_READ_WRITE_TOKEN) to this project.",
        },
        { status: 500 },
      );
    }

    // Local fallback when Blob is not configured: write into public/uploads
    const uploadsDir = path.join(process.cwd(), "public", "uploads");
    await mkdir(uploadsDir, { recursive: true });
    const filename = key.replace(/^uploads\//, "");
    await writeFile(path.join(uploadsDir, filename), bytes);
    return NextResponse.json({ ok: true, url: `/uploads/${filename}` });
  } catch (err) {
    console.error("upload failed", err);
    return NextResponse.json(
      {
        error:
          "Upload failed. Check BLOB_READ_WRITE_TOKEN / Vercel Blob connection.",
      },
      { status: 500 },
    );
  }
}
