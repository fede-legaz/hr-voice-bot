"use strict";

// Archivos de personas (documentos, CV, fotos, audios): privados siempre. Lo único
// público son las imágenes de los portales de empleo, que ve cualquiera que entra.
// Lista de lo público y no de lo privado: una carpeta nueva nace privada.

const { ListObjectsV2Command, PutObjectAclCommand } = require("@aws-sdk/client-s3");

const PUBLIC_PREFIXES = ["portal-assets/"];

function cleanKey(key) {
  let out = String(key || "").replace(/^\/+/, "");
  try {
    out = decodeURIComponent(out);
  } catch {
    // Nombre con un % suelto: se usa como vino.
  }
  return out;
}

function isPublicKey(key) {
  const clean = cleanKey(key);
  if (clean.split("/").includes("..")) return false;
  return PUBLIC_PREFIXES.some((prefix) => clean.startsWith(prefix));
}

// Cierra lo que ya estaba subido con enlace público. No borra ni mueve nada y se puede repetir.
async function closeOldFiles({ client, bucket, parallel = 8 }) {
  let closed = 0;
  let failed = 0;
  let kept = 0;
  let firstError = "";
  let ContinuationToken;
  do {
    const page = await client.send(new ListObjectsV2Command({ Bucket: bucket, ContinuationToken }));
    const keys = [];
    for (const item of page.Contents || []) {
      if (!item.Key) continue;
      if (isPublicKey(item.Key)) kept += 1;
      else keys.push(item.Key);
    }
    for (let i = 0; i < keys.length; i += parallel) {
      await Promise.all(keys.slice(i, i + parallel).map(async (Key) => {
        try {
          await client.send(new PutObjectAclCommand({ Bucket: bucket, Key, ACL: "private" }));
          closed += 1;
        } catch (err) {
          failed += 1;
          if (!firstError) firstError = err?.name || err?.message || "error";
        }
      }));
    }
    ContinuationToken = page.IsTruncated ? page.NextContinuationToken : undefined;
  } while (ContinuationToken);
  return { closed, failed, kept, firstError };
}

module.exports = { cleanKey, closeOldFiles, isPublicKey };
