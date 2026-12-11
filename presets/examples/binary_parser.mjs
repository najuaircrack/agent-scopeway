const MAGIC = 0x53435057;
const HEADER_BYTES = 10;
const MAX_PAYLOAD_BYTES = 65536;

export class FrameParseError extends Error {
  constructor(message, offset) {
    super(`${message} (offset 0x${offset.toString(16)})`);
    this.offset = offset;
  }
}

export function parseFrame(buffer) {
  if (!(buffer instanceof Uint8Array)) {
    throw new FrameParseError('Expected Uint8Array input', 0);
  }
  const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  if (buffer.byteLength < HEADER_BYTES) {
    throw new FrameParseError(`Truncated header: need ${HEADER_BYTES} bytes, got ${buffer.byteLength}`, 0);
  }
  const magic = view.getUint32(0, false);
  if (magic !== MAGIC) {
    throw new FrameParseError(`Invalid magic 0x${magic.toString(16).padStart(8, '0')}`, 0);
  }
  const version = view.getUint8(4);
  const flags = view.getUint8(5);
  const payloadLength = view.getUint32(6, false);
  if (payloadLength > MAX_PAYLOAD_BYTES) {
    throw new FrameParseError(`Payload length ${payloadLength} exceeds limit ${MAX_PAYLOAD_BYTES}`, 6);
  }
  if (HEADER_BYTES + payloadLength > buffer.byteLength) {
    throw new FrameParseError(`Truncated payload: declared ${payloadLength} bytes`, HEADER_BYTES);
  }
  const payload = buffer.subarray(HEADER_BYTES, HEADER_BYTES + payloadLength);
  return { version, flags, payloadLength, payload, bytesConsumed: HEADER_BYTES + payloadLength };
}
