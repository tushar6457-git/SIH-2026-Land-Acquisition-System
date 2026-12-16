/**
 * Pure-JS multipart/form-data parser with hard byte cap and zero dependencies.
 * Designed strictly for single-file prototype uploads (max 10 MB + small overhead).
 */

const path = require('node:path');
const AppError = require('./AppError');

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_MULTIPART_OVERHEAD = 128 * 1024; // 128 KB for headers/fields

const FILE_SIGNATURES = Object.freeze([
  {
    mime: 'application/pdf',
    ext: '.pdf',
    allowedExts: ['.pdf'],
    matches: (buf) =>
      buf.length >= 5 &&
      buf[0] === 0x25 && // %
      buf[1] === 0x50 && // P
      buf[2] === 0x44 && // D
      buf[3] === 0x46 && // F
      buf[4] === 0x2d    // -
  },
  {
    mime: 'image/jpeg',
    ext: '.jpg',
    allowedExts: ['.jpg', '.jpeg'],
    matches: (buf) =>
      buf.length >= 3 &&
      buf[0] === 0xff &&
      buf[1] === 0xd8 &&
      buf[2] === 0xff
  },
  {
    mime: 'image/png',
    ext: '.png',
    allowedExts: ['.png'],
    matches: (buf) =>
      buf.length >= 8 &&
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47 &&
      buf[4] === 0x0d &&
      buf[5] === 0x0a &&
      buf[6] === 0x1a &&
      buf[7] === 0x0a
  }
]);

function validateFileBufferAndExtension(originalFilename, buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new AppError('Uploaded file is empty', 400, 'EMPTY_FILE');
  }
  if (buffer.length > MAX_UPLOAD_BYTES) {
    throw new AppError('File exceeds maximum allowed size of 10 MB', 413, 'FILE_TOO_LARGE');
  }

  const baseName = path.basename(String(originalFilename || '').replace(/\\/g, '/'));
  const ext = path.extname(baseName).toLowerCase();
  const matched = FILE_SIGNATURES.find((sig) => sig.allowedExts.includes(ext));
  if (!matched) {
    throw new AppError(
      'Unsupported file extension. Only PDF, JPG/JPEG, and PNG are allowed.',
      400,
      'INVALID_FILE_TYPE'
    );
  }
  if (!matched.matches(buffer)) {
    throw new AppError(
      'File content signature does not match the declared file type.',
      400,
      'FILE_SIGNATURE_MISMATCH'
    );
  }

  return {
    sanitizedOriginalName: baseName.replace(/[^\w.\- ()\u0900-\u097F]/g, '_').slice(0, 180) || `upload${matched.ext}`,
    mimeType: matched.mime,
    canonicalExt: matched.ext,
    sizeBytes: buffer.length
  };
}

function parseContentDisposition(headerValue) {
  const result = {};
  const nameMatch = /name="([^"]+)"/i.exec(headerValue);
  const fileMatch = /filename="([^"]*)"/i.exec(headerValue);
  if (nameMatch) result.name = nameMatch[1];
  if (fileMatch) result.filename = fileMatch[1];
  return result;
}

function parseMultipartBuffer(rawBuffer, contentTypeHeader) {
  const boundaryMatch = /boundary=(?:"([^"]+)"|([^;\s]+))/i.exec(contentTypeHeader || '');
  if (!boundaryMatch) {
    throw new AppError('Missing multipart boundary in Content-Type header', 400, 'INVALID_MULTIPART');
  }
  const boundary = boundaryMatch[1] || boundaryMatch[2];
  const boundaryBuf = Buffer.from(`--${boundary}`);
  const headerSep = Buffer.from('\r\n\r\n');

  const fields = {};
  const files = [];

  let cursor = rawBuffer.indexOf(boundaryBuf);
  while (cursor !== -1) {
    cursor += boundaryBuf.length;
    if (rawBuffer.slice(cursor, cursor + 2).toString('utf8') === '--') {
      break; // closing boundary
    }
    if (rawBuffer[cursor] === 0x0d && rawBuffer[cursor + 1] === 0x0a) {
      cursor += 2;
    }

    const nextBoundary = rawBuffer.indexOf(boundaryBuf, cursor);
    if (nextBoundary === -1) break;

    let partBuf = rawBuffer.slice(cursor, nextBoundary);
    if (partBuf.length >= 2 && partBuf[partBuf.length - 2] === 0x0d && partBuf[partBuf.length - 1] === 0x0a) {
      partBuf = partBuf.slice(0, partBuf.length - 2);
    }

    const sepIdx = partBuf.indexOf(headerSep);
    if (sepIdx !== -1) {
      const headersRaw = partBuf.slice(0, sepIdx).toString('utf8');
      const bodyBuf = partBuf.slice(sepIdx + 4);
      const dispLine = headersRaw
        .split('\r\n')
        .find((line) => line.toLowerCase().startsWith('content-disposition:'));

      if (dispLine) {
        const meta = parseContentDisposition(dispLine);
        if (meta.filename !== undefined) {
          files.push({
            fieldName: meta.name || 'file',
            originalFilename: meta.filename,
            buffer: bodyBuf
          });
        } else if (meta.name) {
          fields[meta.name] = bodyBuf.toString('utf8');
        }
      }
    }

    cursor = nextBoundary;
  }

  return { fields, files };
}

function readMultipartRequest(req) {
  return new Promise((resolve, reject) => {
    const contentType = String(req.headers['content-type'] || '');
    if (!contentType.toLowerCase().includes('multipart/form-data')) {
      return reject(new AppError('Expected multipart/form-data request', 415, 'UNSUPPORTED_MEDIA_TYPE'));
    }

    const maxBytes = MAX_UPLOAD_BYTES + MAX_MULTIPART_OVERHEAD;
    const chunks = [];
    let total = 0;
    let settled = false;

    req.on('data', (chunk) => {
      if (settled) return;
      total += chunk.length;
      if (total > maxBytes) {
        settled = true;
        reject(new AppError('Upload exceeds maximum allowed size of 10 MB', 413, 'FILE_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on('error', (err) => {
      if (settled) return;
      settled = true;
      reject(new AppError('Upload stream interrupted', 400, 'UPLOAD_ERROR'));
      void err;
    });

    req.on('end', () => {
      if (settled) return;
      settled = true;
      try {
        const fullBuf = Buffer.concat(chunks, total);
        resolve(parseMultipartBuffer(fullBuf, contentType));
      } catch (err) {
        reject(err);
      }
    });
  });
}

module.exports = {
  MAX_UPLOAD_BYTES,
  validateFileBufferAndExtension,
  parseMultipartBuffer,
  readMultipartRequest
};
