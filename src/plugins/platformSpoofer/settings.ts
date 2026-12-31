/*
 * PlatformSpoofer - Equicord & Vencord User Plugin
 * Author & Maintainer: aricxoo
 * SPDX-License-Identifier: MIT
 */

import { definePluginSettings } from "@api/Settings";
import { OptionType } from "@utils/types";

export type PlatformKey =
    | "default"
    | "web"
    | "ios"
    | "android"
    | "xbox"
    | "playstation"
    | "vr";

export const settings = definePluginSettings({
    platform: {
        type: OptionType.SELECT,
        description: "Active spoofed Discord platform.",
        options: [
            { label: "Default (Native)", value: "default", default: true },
            { label: "Discord Web (Chrome)", value: "web" },
            { label: "iOS (iPhone)", value: "ios" },
            { label: "Android (Pixel 9)", value: "android" },
            { label: "Xbox Series X", value: "xbox" },
            { label: "PlayStation 5", value: "playstation" },
            { label: "VR Headset", value: "vr" },
        ],
    },
    showToastNotification: {
        type: OptionType.BOOLEAN,
        default: true,
        description: "Show a toast notification when switching platforms.",
    },
    resetOnLogout: {
        type: OptionType.BOOLEAN,
        default: true,
        description: "Automatically disconnect and reset platform to Default on logout.",
    },
    autoConnectOnStartup: {
        type: OptionType.BOOLEAN,
        default: false,
        description: "Automatically reconnect the last spoofed platform on Discord startup (off by default to prevent login loops).",
    },
});
