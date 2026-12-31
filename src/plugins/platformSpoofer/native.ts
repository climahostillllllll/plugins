/*
 * PlatformSpoofer - Equicord & Vencord User Plugin (Native Main Process)
 * Author & Maintainer: aricxoo
 * SPDX-License-Identifier: MIT
 */

import { randomBytes } from "crypto";
import type { IpcMainInvokeEvent } from "electron";
import * as tls from "tls";

export interface PlatformProperties {
    os: string;
    browser: string;
    device: string;
    system_locale: string;
    browser_user_agent: string;
    browser_version: string;
    os_version: string;
    referrer: string;
    referring_domain: string;
}

let activeSocket: tls.TLSSocket | null = null;
let heartbeatTimer: NodeJS.Timeout | null = null;
let lastSeq: number | null = null;
let sessionNonce = 0;

function encodeClientFrame(opcode: number, payload: Buffer): Buffer {
    const mask = randomBytes(4);
    const len = payload.length;
    let header: Buffer;

    if (len < 126) {
        header = Buffer.alloc(2);
        header[0] = 0x80 | opcode;
        header[1] = 0x80 | len;
    } else if (len < 65536) {
        header = Buffer.alloc(4);
        header[0] = 0x80 | opcode;
        header[1] = 0x80 | 126;
        header.writeUInt16BE(len, 2);
    } else {
        header = Buffer.alloc(10);
        header[0] = 0x80 | opcode;
        header[1] = 0x80 | 127;
        header.writeBigUInt64BE(BigInt(len), 2);
    }

    const masked = Buffer.allocUnsafe(len);
    for (let i = 0; i < len; i++) {
        masked[i] = payload[i] ^ mask[i & 3];
    }

    return Buffer.concat([header, mask, masked]);
}

function sendJson(socket: tls.TLSSocket, obj: unknown) {
    if (socket.destroyed) return;
    const body = Buffer.from(JSON.stringify(obj), "utf8");
    socket.write(encodeClientFrame(0x1, body));
}

function closeActiveConnection() {
    sessionNonce++;
    if (heartbeatTimer) {
        clearInterval(heartbeatTimer);
        heartbeatTimer = null;
    }
    if (activeSocket) {
        const s = activeSocket;
        activeSocket = null;
        try {
            if (!s.destroyed) {
                s.write(encodeClientFrame(0x8, Buffer.alloc(0)));
                s.end();
                s.destroy();
            }
        } catch {
            // ignore
        }
    }
    lastSeq = null;
}

export async function stopSpoof(_event: IpcMainInvokeEvent): Promise<{ ok: boolean; }> {
    closeActiveConnection();
    return { ok: true };
}

export async function startSpoof(
    _event: IpcMainInvokeEvent,
    token: string,
    properties: PlatformProperties
): Promise<{ ok: boolean; error?: string; }> {
    closeActiveConnection();
    if (!token || !properties) {
        return { ok: false, error: "Missing token or properties" };
    }

    const myNonce = ++sessionNonce;
    lastSeq = null;

    return new Promise(resolve => {
        let resolved = false;
        const finish = (res: { ok: boolean; error?: string; }) => {
            if (!resolved) {
                resolved = true;
                resolve(res);
            }
        };

        const socket = tls.connect(443, "gateway.discord.gg", { servername: "gateway.discord.gg" });
        activeSocket = socket;

        let handshakeDone = false;
        let rxBuffer = Buffer.alloc(0);
        let fragmentedPayload: Buffer[] = [];
        let fragmentedOpcode = 0;

        const failTimer = setTimeout(() => {
            if (!resolved) {
                closeActiveConnection();
                finish({ ok: false, error: "Gateway connection timeout" });
            }
        }, 12000);

        socket.on("secureConnect", () => {
            if (myNonce !== sessionNonce) return;
            const key = randomBytes(16).toString("base64");
            const ua = properties.browser_user_agent || "Mozilla/5.0";
            const req = [
                "GET /?v=9&encoding=json HTTP/1.1",
                "Host: gateway.discord.gg",
                "Upgrade: websocket",
                "Connection: Upgrade",
                `Sec-WebSocket-Key: ${key}`,
                "Sec-WebSocket-Version: 13",
                `User-Agent: ${ua}`,
                "",
                "",
            ].join("\r\n");
            socket.write(req);
        });

        const handleMessageText = (text: string) => {
            let payload: any;
            try {
                payload = JSON.parse(text);
            } catch {
                return;
            }

            if (typeof payload.s === "number") {
                lastSeq = payload.s;
            }

            if (payload.op === 10 && payload.d?.heartbeat_interval) {
                const intervalMs = Number(payload.d.heartbeat_interval) || 41250;
                if (heartbeatTimer) clearInterval(heartbeatTimer);
                heartbeatTimer = setInterval(() => {
                    if (myNonce === sessionNonce && activeSocket === socket && !socket.destroyed) {
                        sendJson(socket, { op: 1, d: lastSeq });
                    }
                }, intervalMs);

                sendJson(socket, {
                    op: 2,
                    d: {
                        token,
                        capabilities: 4093,
                        properties,
                        compress: false,
                        client_state: {
                            guild_versions: {},
                            highest_last_message_id: "0",
                            read_state_version: 0,
                            user_guild_settings_version: -1,
                            user_settings_version: -1,
                            private_channels_version: "0",
                            api_code_version: 0,
                        },
                    },
                });
                clearTimeout(failTimer);
                finish({ ok: true });
            }
        };

        const parseFrames = () => {
            while (rxBuffer.length >= 2) {
                const b0 = rxBuffer[0];
                const b1 = rxBuffer[1];
                const fin = (b0 & 0x80) !== 0;
                const opcode = b0 & 0x0f;
                const masked = (b1 & 0x80) !== 0;
                let payloadLen = b1 & 0x7f;
                let offset = 2;

                if (payloadLen === 126) {
                    if (rxBuffer.length < 4) return;
                    payloadLen = rxBuffer.readUInt16BE(2);
                    offset = 4;
                } else if (payloadLen === 127) {
                    if (rxBuffer.length < 10) return;
                    payloadLen = Number(rxBuffer.readBigUInt64BE(2));
                    offset = 10;
                }

                if (masked) {
                    if (rxBuffer.length < offset + 4) return;
                    offset += 4;
                }

                if (rxBuffer.length < offset + payloadLen) return;

                let data = rxBuffer.subarray(offset, offset + payloadLen);
                if (masked) {
                    const maskKey = rxBuffer.subarray(offset - 4, offset);
                    const unmasked = Buffer.allocUnsafe(payloadLen);
                    for (let i = 0; i < payloadLen; i++) {
                        unmasked[i] = data[i] ^ maskKey[i & 3];
                    }
                    data = unmasked;
                }

                rxBuffer = rxBuffer.subarray(offset + payloadLen);

                if (opcode === 0x8) {
                    closeActiveConnection();
                    return;
                }
                if (opcode === 0x9) {
                    if (!socket.destroyed) socket.write(encodeClientFrame(0xA, data));
                    continue;
                }
                if (opcode === 0xA) continue;

                if (opcode !== 0x0) {
                    fragmentedOpcode = opcode;
                    fragmentedPayload = [Buffer.from(data)];
                } else {
                    fragmentedPayload.push(Buffer.from(data));
                }

                if (fin && fragmentedOpcode === 0x1) {
                    const full = Buffer.concat(fragmentedPayload).toString("utf8");
                    fragmentedPayload = [];
                    fragmentedOpcode = 0;
                    handleMessageText(full);
                } else if (fin) {
                    fragmentedPayload = [];
                    fragmentedOpcode = 0;
                }
            }
        };

        socket.on("data", (chunk: Buffer | string) => {
            if (myNonce !== sessionNonce) return;
            const buf = typeof chunk === "string" ? Buffer.from(chunk) : chunk;
            rxBuffer = Buffer.concat([rxBuffer, buf]);

            if (!handshakeDone) {
                const idx = rxBuffer.indexOf("\r\n\r\n");
                if (idx === -1) return;
                const headerStr = rxBuffer.subarray(0, idx).toString("utf8");
                if (!headerStr.includes("101 Switching Protocols")) {
                    clearTimeout(failTimer);
                    closeActiveConnection();
                    finish({ ok: false, error: "WebSocket upgrade rejected" });
                    return;
                }
                handshakeDone = true;
                rxBuffer = rxBuffer.subarray(idx + 4);
            }

            parseFrames();
        });

        socket.on("error", err => {
            if (myNonce !== sessionNonce) return;
            clearTimeout(failTimer);
            closeActiveConnection();
            finish({ ok: false, error: err?.message || "Socket error" });
        });

        socket.on("close", () => {
            if (myNonce !== sessionNonce) return;
            clearTimeout(failTimer);
            closeActiveConnection();
            finish({ ok: false, error: "Socket closed before IDENTIFY" });
        });
    });
}
