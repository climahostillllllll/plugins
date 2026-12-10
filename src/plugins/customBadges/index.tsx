/*
 * Vencord, a Discord client mod
 * Copyright (c) 2025 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { addProfileBadge, BadgePosition, ProfileBadge, removeProfileBadge } from "@api/Badges";
import { definePluginSettings } from "@api/Settings";
import { EquicordDevs } from "@utils/constants";
import definePlugin, { OptionType } from "@utils/types";

// =============================================
// COMO USAR:
// 1. Ative o plugin nas configurações do Equicord
// 2. Em "Badge Image URL" coloque o link da imagem (pode ser .png, .webp, .gif)
// 3. Em "Badge Tooltip" coloque o texto que aparece ao passar o mouse
// 4. Em "Your Discord User ID" coloque seu ID do Discord
//    (clique direito no seu perfil > Copiar ID de Usuário)
// 5. Reinicie o Discord
// =============================================

const settings = definePluginSettings({
    badgeImage: {
        type: OptionType.STRING,
        description: "Badge Image URL (link da imagem, ex: https://i.imgur.com/xyz.png)",
        default: "https://cdn.discordapp.com/emojis/1075509868531933225.webp",
        restartNeeded: true,
    },
    badgeTooltip: {
        type: OptionType.STRING,
        description: "Badge Tooltip (texto que aparece ao passar o mouse)",
        default: "Minha Insígnia",
        restartNeeded: true,
    },
    userId: {
        type: OptionType.STRING,
        description: "Your Discord User ID (seu ID do Discord)",
        default: "",
        restartNeeded: true,
    },
});

let badge: ProfileBadge | null = null;

export default definePlugin({
    name: "CustomBadge",
    description: "Adiciona uma insígnia personalizada no seu perfil do Discord",
    authors: [EquicordDevs.Wolfie],
    settings,

    start() {
        const { badgeImage, badgeTooltip, userId } = settings.store;

        if (!userId || !badgeImage) return;

        badge = {
            id: "custom-badge-local",
            description: badgeTooltip || "Custom Badge",
            iconSrc: badgeImage,
            position: BadgePosition.START,
            props: {
                style: {
                    borderRadius: "50%",
                    transform: "scale(0.9)",
                },
            },
            shouldShow: ({ userId: profileUserId }) => profileUserId === userId,
        };

        addProfileBadge(badge);
    },

    stop() {
        if (badge) {
            removeProfileBadge(badge);
            badge = null;
        }
    },
});