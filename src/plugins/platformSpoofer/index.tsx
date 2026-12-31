/*
 * PlatformSpoofer - Equicord & Vencord User Plugin
 * Author & Maintainer: aricxoo
 * SPDX-License-Identifier: MIT
 */

import { UserAreaButton, UserAreaRenderProps } from "@api/UserArea";
import { Logger } from "@utils/Logger";
import definePlugin, { PluginNative } from "@utils/types";
import { findByPropsLazy } from "@webpack";
import {
    React,
    ReactDOM,
    showToast,
    useEffect,
    useRef,
    useState,
} from "@webpack/common";

import { PlatformKey, settings } from "./settings";

const logger = new Logger("PlatformSpoofer");
const TokenModule = findByPropsLazy("getToken");
const Native = VencordNative.pluginHelpers.PlatformSpoofer as PluginNative<typeof import("./native")>;

interface PlatformProperties {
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

interface PlatformMeta {
    key: PlatformKey;
    label: string;
    badge: string;
    properties?: PlatformProperties;
}

const PLATFORMS: PlatformMeta[] = [
    {
        key: "default",
        label: "Default (Native)",
        badge: "OFF",
    },
    {
        key: "web",
        label: "Discord Web (Chrome)",
        badge: "WEB",
        properties: {
            os: "Windows",
            browser: "Discord Web",
            device: "",
            system_locale: "en-US",
            browser_user_agent:
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
            browser_version: "131.0.0.0",
            os_version: "10",
            referrer: "",
            referring_domain: "",
        },
    },
    {
        key: "ios",
        label: "iOS (iPhone)",
        badge: "iOS",
        properties: {
            os: "iOS",
            browser: "Discord iOS",
            device: "iPhone17,1",
            system_locale: "en-US",
            browser_user_agent: "Discord/270.0 CFNetwork/1568.300.101 Darwin/24.3.0",
            browser_version: "270.0",
            os_version: "18.3",
            referrer: "",
            referring_domain: "",
        },
    },
    {
        key: "android",
        label: "Android (Pixel 9)",
        badge: "AND",
        properties: {
            os: "Android",
            browser: "Discord Android",
            device: "Pixel 9",
            system_locale: "en-US",
            browser_user_agent: "Discord-Android/270012;RNA",
            browser_version: "270.12",
            os_version: "15",
            referrer: "",
            referring_domain: "",
        },
    },
    {
        key: "xbox",
        label: "Xbox Series X",
        badge: "XBOX",
        properties: {
            os: "Console",
            browser: "Discord Embedded",
            device: "Xbox Series X",
            system_locale: "en-US",
            browser_user_agent:
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64; Xbox; Xbox Series X) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0",
            browser_version: "",
            os_version: "",
            referrer: "",
            referring_domain: "",
        },
    },
    {
        key: "playstation",
        label: "PlayStation 5",
        badge: "PS5",
        properties: {
            os: "Console",
            browser: "Discord Embedded",
            device: "PlayStation 5",
            system_locale: "en-US",
            browser_user_agent:
                "Mozilla/5.0 (PlayStation 5 10.00) AppleWebKit/605.1.15 (KHTML, like Gecko)",
            browser_version: "",
            os_version: "",
            referrer: "",
            referring_domain: "",
        },
    },
    {
        key: "vr",
        label: "VR Headset",
        badge: "VR",
        properties: {
            os: "Console",
            browser: "Discord VR",
            device: "Quest 3",
            system_locale: "en-US",
            browser_user_agent: "DiscordVR/12.45",
            browser_version: "23.7.91",
            os_version: "10.0.45",
            referrer: "",
            referring_domain: "",
        },
    },
];

let activeSpoofKey: PlatformKey = "default";

function getPlatformMeta(key: PlatformKey): PlatformMeta {
    return PLATFORMS.find(p => p.key === key) ?? PLATFORMS[0];
}

function notify(text: string) {
    if (!settings.store.showToastNotification) return;
    try {
        showToast({ text, variant: "success" });
    } catch {
        logger.info(text);
    }
}

async function disconnectSpoofSocket() {
    activeSpoofKey = "default";
    try {
        await Native.stopSpoof();
    } catch (err) {
        logger.warn("Error stopping native spoof socket:", err);
    }
}

async function connectSpoofSocket(key: PlatformKey) {
    const meta = getPlatformMeta(key);
    if (!meta.properties) {
        await disconnectSpoofSocket();
        return;
    }

    let token: string | null = null;
    try {
        token = TokenModule?.getToken?.() ?? null;
    } catch {
        token = null;
    }

    if (!token) {
        logger.warn("Cannot start spoof session: user token not available yet.");
        return;
    }

    activeSpoofKey = key;
    try {
        const res = await Native.startSpoof(token, meta.properties);
        if (res?.ok) {
            logger.info(`Started native spoof session as ${meta.label}`);
        } else {
            logger.warn(`Failed to start native spoof session: ${res?.error ?? "unknown error"}`);
        }
    } catch (err) {
        logger.error("Failed to invoke native startSpoof:", err);
    }
}

function switchPlatform(key: PlatformKey) {
    settings.store.platform = key;
    const meta = getPlatformMeta(key);

    if (key === "default") {
        void disconnectSpoofSocket();
        notify("Platform Spoofer: Reset to Native");
        return;
    }

    void connectSpoofSocket(key);
    notify(`Platform Spoofer: Switched to ${meta.label}`);
}

function DeviceSpoofIcon() {
    return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6Zm2 0v7h12V6H6Zm-3 11a1 1 0 0 1 1-1h16a1 1 0 1 1 0 2H4a1 1 0 0 1-1-1Z" />
        </svg>
    );
}

function PlatformSpooferButton(props: UserAreaRenderProps) {
    const [open, setOpen] = useState(false);
    const [menuPos, setMenuPos] = useState<{ left: number; bottom: number; }>({ left: 12, bottom: 64 });
    const [activePlatform, setActivePlatform] = useState<PlatformKey>(
        (settings.store.platform as PlatformKey) || "default"
    );
    const containerRef = useRef<HTMLDivElement | null>(null);
    const menuRef = useRef<HTMLDivElement | null>(null);

    const updatePosition = () => {
        const rect = containerRef.current?.getBoundingClientRect();
        if (!rect) return;
        const menuWidth = 224;
        const left = Math.max(8, Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 8));
        const bottom = Math.max(8, window.innerHeight - rect.top + 8);
        setMenuPos({ left, bottom });
    };

    useEffect(() => {
        if (!open) return;
        updatePosition();

        const handleClickOutside = (e: MouseEvent) => {
            const target = e.target as Node;
            if (
                containerRef.current &&
                !containerRef.current.contains(target) &&
                !menuRef.current?.contains(target)
            ) {
                setOpen(false);
            }
        };
        const handleResize = () => updatePosition();

        document.addEventListener("mousedown", handleClickOutside);
        window.addEventListener("resize", handleResize);
        return () => {
            document.removeEventListener("mousedown", handleClickOutside);
            window.removeEventListener("resize", handleResize);
        };
    }, [open]);

    const currentMeta = getPlatformMeta(activePlatform);
    const isSpoofing = activePlatform !== "default";
    const tooltip = isSpoofing
        ? `Platform Spoofer: ${currentMeta.label}`
        : "Platform Spoofer: Off (Native)";

    const handleSelect = (key: PlatformKey) => {
        setActivePlatform(key);
        setOpen(false);
        switchPlatform(key);
    };

    const popupMenu = open && typeof document !== "undefined"
        ? ReactDOM.createPortal(
            <div
                ref={menuRef}
                style={{
                    position: "fixed",
                    bottom: menuPos.bottom,
                    left: menuPos.left,
                    width: 224,
                    maxHeight: "calc(100vh - 24px)",
                    overflowY: "auto",
                    backgroundColor: "var(--background-floating, #18191c)",
                    border: "1px solid var(--background-modifier-accent, rgba(255,255,255,0.08))",
                    borderRadius: 8,
                    padding: 6,
                    boxShadow: "0 8px 24px rgba(0, 0, 0, 0.55)",
                    zIndex: 99999,
                    display: "flex",
                    flexDirection: "column",
                    gap: 2,
                }}
            >
                <div
                    style={{
                        fontSize: 11,
                        fontWeight: 700,
                        textTransform: "uppercase",
                        letterSpacing: "0.04em",
                        color: "var(--header-secondary, #b5bac1)",
                        padding: "4px 8px 6px",
                    }}
                >
                    Spoof Platform
                </div>
                {PLATFORMS.map(p => {
                    const selected = p.key === activePlatform;
                    return (
                        <button
                            key={p.key}
                            type="button"
                            onClick={() => handleSelect(p.key)}
                            style={{
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                                width: "100%",
                                padding: "6px 8px",
                                border: "none",
                                borderRadius: 4,
                                backgroundColor: selected
                                    ? "var(--brand-experiment, #5865f2)"
                                    : "transparent",
                                color: selected
                                    ? "#ffffff"
                                    : "var(--interactive-normal, #dbdee1)",
                                fontSize: 13,
                                fontWeight: selected ? 600 : 500,
                                cursor: "pointer",
                                textAlign: "left",
                            }}
                        >
                            <span>{p.label}</span>
                            <span
                                style={{
                                    fontSize: 10,
                                    fontWeight: 700,
                                    opacity: selected ? 1 : 0.7,
                                    padding: "1px 5px",
                                    borderRadius: 4,
                                    backgroundColor: selected
                                        ? "rgba(255,255,255,0.2)"
                                        : "rgba(255,255,255,0.08)",
                                }}
                            >
                                {p.badge}
                            </span>
                        </button>
                    );
                })}
                <div
                    style={{
                        fontSize: 10,
                        color: "var(--text-muted, #949ba4)",
                        padding: "6px 8px 2px",
                        borderTop: "1px solid var(--background-modifier-accent, rgba(255,255,255,0.06))",
                        marginTop: 4,
                    }}
                >
                    Instant switch · No restart
                </div>
            </div>,
            document.body
        )
        : null;

    return (
        <div ref={containerRef} style={{ position: "relative", display: "inline-flex" }}>
            <UserAreaButton
                tooltipText={tooltip}
                icon={<DeviceSpoofIcon />}
                role="button"
                aria-label="Platform Spoofer"
                redGlow={isSpoofing}
                plated={props?.nameplate != null}
                onClick={() => setOpen(prev => !prev)}
            />
            {popupMenu}
        </div>
    );
}

export default definePlugin({
    name: "PlatformSpoofer",
    description:
        "Spoof your Discord client platform (Web, iOS, Android, Xbox, PlayStation, VR) directly from a user area button next to Mic & Deafen without restarting.",
    authors: [{ name: "aricxoo", id: 0n }],
    tags: ["Utility"],
    dependencies: ["UserAreaAPI"],
    settings,
    userAreaButton: {
        icon: DeviceSpoofIcon,
        render: PlatformSpooferButton,
    },
    flux: {
        CONNECTION_OPEN() {
            const saved = (settings.store.platform as PlatformKey) || "default";
            if (settings.store.autoConnectOnStartup && saved !== "default" && activeSpoofKey !== saved) {
                void connectSpoofSocket(saved);
            }
        },
        CONNECTION_CLOSED(event: { code?: number; }) {
            if (event?.code === 4004) {
                void disconnectSpoofSocket();
                if (settings.store.resetOnLogout) {
                    settings.store.platform = "default";
                }
            }
        },
        LOGOUT() {
            void disconnectSpoofSocket();
            if (settings.store.resetOnLogout) {
                settings.store.platform = "default";
            }
        },
    },
    start() {
        const saved = (settings.store.platform as PlatformKey) || "default";
        if (settings.store.autoConnectOnStartup && saved !== "default") {
            void connectSpoofSocket(saved);
        } else if (!settings.store.autoConnectOnStartup && saved !== "default") {
            settings.store.platform = "default";
        }
    },
    stop() {
        void disconnectSpoofSocket();
    },
});
